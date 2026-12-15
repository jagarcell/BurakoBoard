import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/api/client';
import useEchoReconnect from '@/hooks/useEchoReconnect';

export default function useScoringAlerts(gameId, isHost, roundNumber, viewerId) {
    const [alerts, setAlerts] = useState([]);
    const [error, setError] = useState('');
    const [receiptError, setReceiptError] = useState('');
    const [soundEnabled, setSoundEnabled] = useState(false);
    const [soundError, setSoundError] = useState('');
    const [alertBeat, setAlertBeat] = useState(false);
    const audio = useRef(null);
    const removed = useRef(new Set());
    const pending = useRef(new Set());
    const received = useRef(new Set());
    const receiving = useRef(new Set());
    const failedReceipts = useRef(new Set());
    const changes = useRef([]);
    const generation = useRef(0);
    const refreshSequence = useRef(0);
    const refreshing = useRef(false);

    const applyChange = useCallback((list, change) => {
        const ids = change.removed_ids ?? [];
        const receiptIds = change.received_ids ?? [];
        const next = list.filter((alert) => !ids.includes(alert.id)).map((alert) =>
            receiptIds.includes(alert.id) ? { ...alert, received: true } : alert,
        );
        if (change.alert && (isHost || (viewerId != null && change.alert.viewer_id === viewerId)) && !removed.current.has(change.alert.id) && !pending.current.has(change.alert.id) && !next.some((a) => a.id === change.alert.id)) {
            next.push({ ...change.alert, received: change.alert.received || received.current.has(change.alert.id) });
        }
        return next;
    }, [isHost, viewerId]);

    const refresh = useCallback(async () => {
        if (!gameId) return;
        const current = generation.current;
        const sequence = ++refreshSequence.current;
        failedReceipts.current.clear();
        refreshing.current = true;
        const start = changes.current.length;
        try {
            const response = await api.get(`/games/${gameId}/scoring-alerts`);
            if (current !== generation.current || sequence !== refreshSequence.current) return;
            const snapshot = response.data?.data?.alerts;
            if (!Array.isArray(snapshot)) throw new Error('Invalid scoring alerts response');
            const currentAlerts = snapshot.filter((alert) => (isHost || (viewerId != null && alert.viewer_id === viewerId)) && !removed.current.has(alert.id) && !pending.current.has(alert.id))
                .map((alert) => ({ ...alert, received: alert.received || received.current.has(alert.id) }));
            setAlerts(changes.current.slice(start).reduce(applyChange, currentAlerts));
            changes.current = [];
            refreshing.current = false;
            setError('');
            if (failedReceipts.current.size === 0) setReceiptError('');
        } catch {
            if (current === generation.current && sequence === refreshSequence.current) {
                changes.current = [];
                refreshing.current = false;
                setError('Could not load scoring alerts. Reconnect and try again.');
            }
        }
    }, [gameId, isHost, viewerId, applyChange]);
    useEchoReconnect(refresh);

    useEffect(() => {
        generation.current += 1;
        changes.current = [];
        refreshing.current = false;
        removed.current = new Set();
        pending.current = new Set();
        received.current = new Set();
        receiving.current = new Set();
        failedReceipts.current = new Set();
        setAlerts([]);
        setError('');
        setReceiptError('');
        if (!gameId) return;
        const channel = window.Echo?.private(`game.${gameId}`);
        const onChange = (change) => {
            (change.removed_ids ?? []).forEach((id) => removed.current.add(id));
            (change.received_ids ?? []).forEach((id) => received.current.add(id));
            if (refreshing.current) changes.current.push(change);
            setAlerts((current) => applyChange(current, change));
        };
        channel?.listen('.scoring.alerts.changed', onChange);
        if (channel) channel.subscribed(refresh);
        else refresh();
        return () => {
            generation.current += 1;
            channel?.stopListening('.scoring.alerts.changed', onChange);
        };
    }, [gameId, isHost, refresh, applyChange]);

    const requestAlert = useCallback(async (teamId, inputKey) => {
        const currentGeneration = generation.current;
        try {
            const response = await api.post(`/games/${gameId}/scoring-alerts`, {
                team_id: teamId, round_number: roundNumber, input_key: String(inputKey),
            });
            if (currentGeneration !== generation.current) return;
            const alert = response.data?.data?.alert;
            if (!alert || alert.viewer_id !== viewerId) throw new Error('Invalid scoring alert response');
            const change = { alert };
            if (refreshing.current) changes.current.push(change);
            setAlerts((current) => applyChange(current, change));
            if (response.data?.data?.broadcast_delivered === false) {
                setError('Alert saved, but live delivery failed. The host must reconnect to see it.');
            } else {
                setError('');
            }
        } catch {
            if (currentGeneration === generation.current) {
                setError('Could not send the scoring alert. Please try again.');
            }
        }
    }, [gameId, roundNumber, viewerId, applyChange]);

    useEffect(() => {
        if (!isHost || !gameId) return;
        const ids = alerts.filter((alert) => !alert.received && !receiving.current.has(alert.id) && !failedReceipts.current.has(alert.id))
            .map((alert) => alert.id);
        if (!ids.length) return;

        const currentGeneration = generation.current;
        ids.forEach((id) => receiving.current.add(id));
        api.post(`/games/${gameId}/scoring-alerts/receive`, { ids }).then((response) => {
            if (currentGeneration !== generation.current) return;
            const receiptIds = response.data?.data?.received_ids;
            if (!Array.isArray(receiptIds)) throw new Error('Invalid scoring alert receipt response');
            receiptIds.forEach((id) => received.current.add(id));
            const missingIds = ids.filter((id) => !receiptIds.includes(id));
            missingIds.forEach((id) => removed.current.add(id));
            const change = { received_ids: receiptIds, removed_ids: missingIds };
            if (refreshing.current) changes.current.push(change);
            setAlerts((current) => applyChange(current, change));
            setReceiptError(response.data?.data?.broadcast_delivered === false
                ? 'Receipt saved, but viewers must reconnect to see it.'
                : failedReceipts.current.size ? 'Could not confirm alert receipt. Reconnect and try again.' : '');
        }).catch(() => {
            if (currentGeneration !== generation.current) return;
            ids.forEach((id) => failedReceipts.current.add(id));
            setReceiptError('Could not confirm alert receipt. Reconnect and try again.');
        }).finally(() => {
            if (currentGeneration === generation.current) ids.forEach((id) => receiving.current.delete(id));
        });
    }, [alerts, gameId, isHost, applyChange]);

    const acknowledge = useCallback(async (teamId, inputKey) => {
        const acknowledged = alerts.filter((a) => a.team_id === teamId && a.input_key === String(inputKey));
        const ids = acknowledged.map((a) => a.id);
        if (!ids.length) return;
        const currentGeneration = generation.current;
        ids.forEach((id) => pending.current.add(id));
        setAlerts((current) => current.filter((a) => !ids.includes(a.id)));
        try {
            const response = await api.post(`/games/${gameId}/scoring-alerts/acknowledge`, { ids });
            if (currentGeneration !== generation.current) return;
            ids.forEach((id) => removed.current.add(id));
            ids.forEach((id) => pending.current.delete(id));
            setAlerts((current) => current.filter((a) => !ids.includes(a.id)));
            setError(response.data?.data?.broadcast_delivered === false
                ? 'Alert acknowledged, but other clients must reconnect to see the update.'
                : '');
        } catch {
            if (currentGeneration !== generation.current) return;
            ids.forEach((id) => pending.current.delete(id));
            setAlerts((current) => [
                ...current,
                ...acknowledged.filter((a) => !removed.current.has(a.id) && !current.some((item) => item.id === a.id))
                    .map((a) => ({ ...a, received: a.received || received.current.has(a.id) })),
            ]);
            setError('Could not acknowledge the scoring alert. Please try again.');
        }
    }, [alerts, gameId]);

    useEffect(() => {
        let active = true;
        let attempt = 0;
        const unlock = (event) => {
            if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
            const currentAttempt = ++attempt;
            const fail = () => {
                if (!active || currentAttempt !== attempt) return;
                setSoundEnabled(false);
                setSoundError('Alert sound is unavailable. Check audio permissions and interact with the page to retry.');
            };
            try {
                const AudioCtor = window.AudioContext ?? window.webkitAudioContext;
                if (!AudioCtor) throw new Error('Audio unavailable');
                const existing = audio.current;
                audio.current ??= new AudioCtor();
                if (existing && audio.current.state === 'running') {
                    setSoundEnabled(true);
                    setSoundError('');
                    return;
                }
                audio.current.resume().then(() => {
                    if (!active || currentAttempt !== attempt) return;
                    if (audio.current?.state !== 'running') {
                        fail();
                        return;
                    }
                    setSoundEnabled(true);
                    setSoundError('');
                }).catch(fail);
            } catch {
                fail();
            }
        };
        const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
        events.forEach((name) => document.addEventListener(name, unlock, true));
        return () => {
            active = false;
            events.forEach((name) => document.removeEventListener(name, unlock, true));
        };
    }, []);

    useEffect(() => {
        if (!isHost || alerts.length === 0) {
            setAlertBeat(false);
            return;
        }
        let pulseTimer;
        const beat = () => {
            setAlertBeat(true);
            pulseTimer = setTimeout(() => setAlertBeat(false), 200);
            if (!soundEnabled) return;
            const ctx = audio.current;
            try {
                if (!ctx || ctx.state !== 'running') throw new Error('Audio interrupted');
                const oscillator = ctx.createOscillator();
                const gain = ctx.createGain();
                oscillator.type = 'square';
                oscillator.frequency.value = 220;
                gain.gain.value = 0.06;
                oscillator.connect(gain);
                gain.connect(ctx.destination);
                oscillator.start();
                oscillator.stop(ctx.currentTime + 0.2);
            } catch {
                setSoundEnabled(false);
                setSoundError('Alert sound was interrupted. Interact with the page to retry.');
            }
        };
        beat();
        const timer = setInterval(beat, 1200);
        return () => {
            clearInterval(timer);
            clearTimeout(pulseTimer);
        };
    }, [alerts.length, isHost, soundEnabled]);

    useEffect(() => () => {
        const context = audio.current;
        audio.current = null;
        context?.close().catch((error) => console.error('Could not close scoring alert audio', error));
    }, []);

    const notice = !isHost && alerts.length > 0 ? 'Alert saved for the host.' : '';
    return { alerts, alertBeat, error: error || receiptError || (isHost ? soundError : ''), notice, requestAlert, acknowledge };
}
