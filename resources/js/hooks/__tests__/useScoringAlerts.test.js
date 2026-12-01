import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import useScoringAlerts from '@/hooks/useScoringAlerts';
import api from '@/api/client';

vi.mock('@/api/client', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@/hooks/useEchoReconnect', () => ({ default: vi.fn() }));

describe('useScoringAlerts', () => {
    let handler;
    let channel;

    beforeEach(() => {
        vi.clearAllMocks();
        handler = null;
        channel = {
            listen: vi.fn((name, callback) => { handler = callback; }),
            subscribed: vi.fn((callback) => callback()),
            stopListening: vi.fn(),
        };
        window.Echo = { private: vi.fn(() => channel) };
        api.get.mockResolvedValue({ data: { data: { alerts: [] } } });
        api.post.mockResolvedValue({ data: {} });
    });

    afterEach(() => {
        delete window.Echo;
        delete window.AudioContext;
        vi.useRealTimers();
    });

    it('receives multiple alerts and acknowledges only the selected input', async () => {
        const { result } = renderHook(() => useScoringAlerts(5, true, 1));
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        act(() => {
            handler({ alert: { id: 1, team_id: 2, input_key: '1' } });
            handler({ alert: { id: 2, team_id: 2, input_key: 'cardsInHand' } });
        });
        expect(result.current.alerts).toHaveLength(2);
        await act(() => result.current.acknowledge(2, '1'));
        expect(api.post).toHaveBeenCalledWith('/games/5/scoring-alerts/acknowledge', { ids: [1] });
        expect(result.current.alerts.map((alert) => alert.id)).toEqual([2]);
    });

    it('preserves an alert and reports an error when acknowledgment fails', async () => {
        api.get.mockResolvedValue({ data: { data: { alerts: [{ id: 1, team_id: 2, input_key: '1' }] } } });
        api.post.mockRejectedValue(new Error('offline'));
        const { result } = renderHook(() => useScoringAlerts(5, true, 1));
        await waitFor(() => expect(result.current.alerts).toHaveLength(1));
        await act(() => result.current.acknowledge(2, '1'));
        expect(result.current.alerts).toHaveLength(1);
        expect(result.current.error).toMatch(/could not acknowledge/i);
    });

    it('merges a live alert received while the initial snapshot is loading', async () => {
        let resolve;
        api.get.mockReturnValue(new Promise((done) => { resolve = done; }));
        const { result } = renderHook(() => useScoringAlerts(5, true, 1));
        act(() => handler({ alert: { id: 2, team_id: 2, input_key: '1' } }));
        await act(async () => resolve({ data: { data: { alerts: [] } } }));
        expect(result.current.alerts.map((alert) => alert.id)).toEqual([2]);
    });

    it('requests the correct team, input and round', async () => {
        const { result } = renderHook(() => useScoringAlerts(5, false, 3));
        await act(() => result.current.requestAlert(2, '1:2'));
        expect(api.post).toHaveBeenCalledWith('/games/5/scoring-alerts', {
            team_id: 2, round_number: 3, input_key: '1:2',
        });
    });

    it('reports when an alert is saved but live broadcast fails', async () => {
        api.post.mockResolvedValue({ data: { data: { broadcast_delivered: false } } });
        const { result } = renderHook(() => useScoringAlerts(5, false, 3));
        await act(() => result.current.requestAlert(2, '1'));
        expect(result.current.error).toMatch(/saved, but live delivery failed/i);
    });

    it.each(['click', 'touchEnd', 'keyDown'])('unlocks audio on a %s gesture before a game is selected', async (gesture) => {
        const context = {
            state: 'suspended',
            resume: vi.fn().mockImplementation(function () {
                context.state = 'running';
                return Promise.resolve();
            }),
            close: vi.fn().mockResolvedValue(),
        };
        window.AudioContext = vi.fn(function () { return context; });
        const { rerender, unmount } = renderHook(
            ({ gameId, isHost }) => useScoringAlerts(gameId, isHost, 1),
            { initialProps: { gameId: null, isHost: false } },
        );
        expect(window.AudioContext).not.toHaveBeenCalled();
        await act(async () => fireEvent[gesture](document));
        expect(context.resume).toHaveBeenCalledTimes(1);
        rerender({ gameId: 5, isHost: true });
        fireEvent[gesture](document);
        expect(window.AudioContext).toHaveBeenCalledTimes(1);
        unmount();
        fireEvent[gesture](document);
        expect(context.close).toHaveBeenCalledTimes(1);
        expect(context.resume).toHaveBeenCalledTimes(1);
    });

    it('reports a blocked audio unlock and retries on the next gesture', async () => {
        const context = {
            state: 'suspended',
            resume: vi.fn()
                .mockRejectedValueOnce(new Error('blocked'))
                .mockImplementation(() => {
                    context.state = 'running';
                    return Promise.resolve();
                }),
            close: vi.fn().mockResolvedValue(),
        };
        window.AudioContext = vi.fn(function () { return context; });
        const { result } = renderHook(() => useScoringAlerts(5, true, 1));
        await act(async () => fireEvent.click(document));
        expect(result.current.error).toMatch(/audio permissions/i);
        await act(async () => fireEvent.keyDown(document, { key: 'Enter' }));
        expect(context.resume).toHaveBeenCalledTimes(2);
        expect(result.current.error).toBe('');
    });

    it('starts an outstanding alert after the first gesture unlocks audio', async () => {
        const oscillator = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), frequency: {} };
        const context = {
            state: 'suspended', currentTime: 0, destination: {},
            resume: vi.fn().mockImplementation(() => {
                context.state = 'running';
                return Promise.resolve();
            }),
            close: vi.fn().mockResolvedValue(),
            createOscillator: vi.fn(() => oscillator),
            createGain: vi.fn(() => ({ gain: {}, connect: vi.fn() })),
        };
        window.AudioContext = vi.fn(function () { return context; });
        renderHook(() => useScoringAlerts(5, true, 1));
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        act(() => handler({ alert: { id: 1, team_id: 2, input_key: '1' } }));
        expect(oscillator.start).not.toHaveBeenCalled();
        await act(async () => fireEvent.touchEnd(document));
        expect(oscillator.start).toHaveBeenCalledTimes(1);
    });

    it('does not attempt to unlock on touch pointerdown before touchend', async () => {
        const context = {
            state: 'suspended',
            resume: vi.fn().mockImplementation(() => {
                context.state = 'running';
                return Promise.resolve();
            }),
            close: vi.fn().mockResolvedValue(),
        };
        window.AudioContext = vi.fn(function () { return context; });
        renderHook(() => useScoringAlerts(5, true, 1));
        const event = new Event('pointerdown', { bubbles: true });
        Object.defineProperty(event, 'pointerType', { value: 'touch' });
        fireEvent(document, event);
        expect(window.AudioContext).not.toHaveBeenCalled();
        await act(async () => fireEvent.touchEnd(document));
        expect(context.resume).toHaveBeenCalledTimes(1);
    });

    it('resumes an interrupted alert on the next gesture', async () => {
        const oscillator = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), frequency: {} };
        const context = {
            state: 'running', currentTime: 0, destination: {},
            resume: vi.fn().mockImplementation(() => {
                context.state = 'running';
                return Promise.resolve();
            }),
            close: vi.fn().mockResolvedValue(),
            createOscillator: vi.fn(() => oscillator),
            createGain: vi.fn(() => ({ gain: {}, connect: vi.fn() })),
        };
        window.AudioContext = vi.fn(function () { return context; });
        const { result } = renderHook(() => useScoringAlerts(5, true, 1));
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        await act(async () => fireEvent.click(document));
        vi.useFakeTimers();
        act(() => handler({ alert: { id: 1, team_id: 2, input_key: '1' } }));
        context.state = 'interrupted';
        act(() => vi.advanceTimersByTime(1200));
        expect(result.current.error).toMatch(/interrupted/i);
        await act(async () => fireEvent.touchEnd(document));
        expect(result.current.error).toBe('');
        expect(oscillator.start).toHaveBeenCalledTimes(2);
    });

    it('repeats the buzz only while alerts are outstanding', async () => {
        const oscillator = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), frequency: {} };
        const context = {
            state: 'running', currentTime: 0, destination: {},
            resume: vi.fn().mockResolvedValue(),
            close: vi.fn().mockResolvedValue(),
            createOscillator: vi.fn(() => oscillator),
            createGain: vi.fn(() => ({ gain: {}, connect: vi.fn() })),
        };
        window.AudioContext = vi.fn(function () { return context; });
        const { result, unmount } = renderHook(() => useScoringAlerts(5, true, 1));
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        await act(async () => fireEvent.click(document));
        vi.useFakeTimers();
        act(() => handler({ alert: { id: 1, team_id: 2, input_key: '1' } }));
        expect(oscillator.start).toHaveBeenCalledTimes(1);
        expect(result.current.alertBeat).toBe(true);
        act(() => vi.advanceTimersByTime(200));
        expect(result.current.alertBeat).toBe(false);
        act(() => vi.advanceTimersByTime(1000));
        expect(oscillator.start).toHaveBeenCalledTimes(2);
        expect(result.current.alertBeat).toBe(true);
        await act(() => result.current.acknowledge(2, '1'));
        expect(result.current.alertBeat).toBe(false);
        act(() => vi.advanceTimersByTime(2400));
        expect(oscillator.start).toHaveBeenCalledTimes(2);
        unmount();
        vi.useRealTimers();
    });

    it('pulses for host alerts even before audio is enabled and stops when cleared', async () => {
        const { result } = renderHook(() => useScoringAlerts(5, true, 1));
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        vi.useFakeTimers();
        act(() => handler({ alert: { id: 1, team_id: 2, input_key: '1' } }));
        expect(result.current.alertBeat).toBe(true);
        act(() => vi.advanceTimersByTime(200));
        expect(result.current.alertBeat).toBe(false);
        act(() => vi.advanceTimersByTime(1000));
        expect(result.current.alertBeat).toBe(true);
        act(() => handler({ removed_ids: [1] }));
        expect(result.current.alertBeat).toBe(false);
        act(() => vi.advanceTimersByTime(2400));
        expect(result.current.alertBeat).toBe(false);
    });

    it('does not pulse on the viewer dashboard', async () => {
        const { result } = renderHook(() => useScoringAlerts(5, false, 1));
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        act(() => handler({ alert: { id: 1, team_id: 2, input_key: '1' } }));
        expect(result.current.alertBeat).toBe(false);
    });
});
