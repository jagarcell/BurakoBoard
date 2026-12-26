import { describe, it, expect } from 'vitest';
import { parseVoiceCommand, applyAliases } from '@/utils/voiceCommandParser';

const elements = [
    { id: 1, label: 'Burako', input_type: 'boolean' },
    { id: 2, label: 'Clean Canastra', input_type: 'quantity' },
    { id: 3, label: 'Dirty Canastra', input_type: 'quantity' },
    { id: 4, label: 'Clean Cut', input_type: 'boolean' },
    { id: 5, label: 'Dirty A Canastra', input_type: 'quantity' },
];

const teams = [
    { id: 10, name: 'The Cracks' },
    { id: 11, name: 'The Wolves' },
];

describe('parseVoiceCommand', () => {
    describe('save commands', () => {
        it('returns save for "save round"', () => {
            expect(parseVoiceCommand('save round', elements, teams)).toEqual({ type: 'save' });
        });

        it('returns save for "record round"', () => {
            expect(parseVoiceCommand('record round', elements, teams)).toEqual({ type: 'save' });
        });

        it('returns save for "save"', () => {
            expect(parseVoiceCommand('save', elements, teams)).toEqual({ type: 'save' });
        });

        it('returns save for "submit round"', () => {
            expect(parseVoiceCommand('submit round', elements, teams)).toEqual({ type: 'save' });
        });

        it('returns save for "submit"', () => {
            expect(parseVoiceCommand('submit', elements, teams)).toEqual({ type: 'save' });
        });
    });

    describe('element commands — exact match', () => {
        it('parses "add dirty canastra to team 1"', () => {
            const result = parseVoiceCommand('add dirty canastra to team 1', elements, teams);
            expect(result).toEqual({
                type: 'element',
                action: 'add',
                elementId: 3,
                teamId: 10,
                quantity: 1,
            });
        });

        it('parses "remove clean canastra from team 2"', () => {
            const result = parseVoiceCommand('remove clean canastra from team 2', elements, teams);
            expect(result).toEqual({
                type: 'element',
                action: 'remove',
                elementId: 2,
                teamId: 11,
                quantity: 1,
            });
        });

        it('parses "add two dirty canastra to team 2"', () => {
            const result = parseVoiceCommand('add two dirty canastra to team 2', elements, teams);
            expect(result).toEqual({
                type: 'element',
                action: 'add',
                elementId: 3,
                teamId: 11,
                quantity: 2,
            });
        });

        it('parses "add 3 clean canastra to team 1"', () => {
            const result = parseVoiceCommand('add 3 clean canastra to team 1', elements, teams);
            expect(result).toEqual({
                type: 'element',
                action: 'add',
                elementId: 2,
                teamId: 10,
                quantity: 3,
            });
        });

        it('parses "zero dirty canastra for team 1"', () => {
            const result = parseVoiceCommand('zero dirty canastra for team 1', elements, teams);
            expect(result).toEqual({
                type: 'element',
                action: 'zero',
                elementId: 3,
                teamId: 10,
                quantity: 1,
            });
        });

        it('parses "set burako for team 1"', () => {
            const result = parseVoiceCommand('set burako for team 1', elements, teams);
            expect(result).toEqual({
                type: 'element',
                action: 'set',
                elementId: 1,
                teamId: 10,
                quantity: 1,
            });
        });

        it('maps "clear" to zero action', () => {
            const result = parseVoiceCommand('clear dirty canastra for team 2', elements, teams);
            expect(result.action).toBe('zero');
        });

        it('maps "minus" to remove action', () => {
            const result = parseVoiceCommand('minus clean canastra from team 1', elements, teams);
            expect(result.action).toBe('remove');
        });

        it('maps "subtract" to remove action', () => {
            const result = parseVoiceCommand('subtract clean canastra from team 1', elements, teams);
            expect(result.action).toBe('remove');
        });
    });

    describe('word numbers', () => {
        it.each([
            ['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5],
            ['six', 6], ['seven', 7], ['eight', 8], ['nine', 9], ['ten', 10],
        ])('maps "%s" to %d', (word, expected) => {
            const result = parseVoiceCommand(
                `add ${word} dirty canastra to team 1`,
                elements,
                teams,
            );
            expect(result.type).toBe('element');
            expect(result.quantity).toBe(expected);
        });
    });

    describe('fuzzy matching', () => {
        it('matches "dirty canasta" to Dirty Canastra (1 char off)', () => {
            const result = parseVoiceCommand('add dirty canasta to team 1', elements, teams);
            expect(result.type).toBe('element');
            expect(result.elementId).toBe(3);
        });

        it('matches "burako" with case insensitivity', () => {
            const result = parseVoiceCommand('add BURAKO for TEAM 1', elements, teams);
            expect(result.type).toBe('element');
            expect(result.elementId).toBe(1);
        });

        it('matches "clean cut" exactly', () => {
            const result = parseVoiceCommand('add clean cut to team 2', elements, teams);
            expect(result.type).toBe('element');
            expect(result.elementId).toBe(4);
        });
    });

    describe('numbered team targets', () => {
        it.each([
            ['team 1', 10],
            ['team one', 10],
            ['team 2', 11],
            ['team two', 11],
        ])('maps "%s" to the corresponding displayed team', (target, teamId) => {
            const result = parseVoiceCommand(`add burako to ${target}`, elements, teams);
            expect(result).toMatchObject({ type: 'element', teamId });
        });

        it('uses the supplied order rather than IDs or names', () => {
            const result = parseVoiceCommand('add burako to team one', elements, [...teams].reverse());
            expect(result).toMatchObject({ type: 'element', teamId: 11 });
        });

        it.each(['team', 'team 0', 'team 3', 'team three', 'team 12', 'team 1 extra', 'the cracks', '1'])(
            'rejects invalid target "%s"',
            (target) => {
                const result = parseVoiceCommand(`add burako to ${target}`, elements, teams);
                expect(result.type).toBe('unknown');
                expect(result.reason).toContain('Team 1');
            },
        );

        it('rejects a team slot that is not available', () => {
            const result = parseVoiceCommand('add burako to team 2', elements, [teams[0]]);
            expect(result.type).toBe('unknown');
            expect(result.reason).toContain('unavailable');
        });

        it('rejects a missing target', () => {
            const result = parseVoiceCommand('add burako to', elements, teams);
            expect(result.type).toBe('unknown');
            expect(result.reason).toContain('Team 1');
        });
    });

    describe('unknown commands', () => {
        it('returns unknown for unstructured transcript', () => {
            const result = parseVoiceCommand('hello there', elements, teams);
            expect(result.type).toBe('unknown');
            expect(result.reason).toBeTruthy();
        });

        it('returns unknown when element is not recognised', () => {
            const result = parseVoiceCommand('add foobarxyz to team 1', elements, teams);
            expect(result.type).toBe('unknown');
            expect(result.reason).toContain('not recognised');
        });

        it('returns unknown when team is not recognised', () => {
            const result = parseVoiceCommand('add dirty canastra to the xxxxxx', elements, teams);
            expect(result.type).toBe('unknown');
            expect(result.reason).toContain('not recognised');
        });

        it('returns unknown for empty string', () => {
            const result = parseVoiceCommand('', elements, teams);
            expect(result.type).toBe('unknown');
        });
    });

    describe('voice aliases — applyAliases()', () => {
        it('returns the transcript unchanged when no aliases are provided', () => {
            expect(applyAliases('add morocco to team 1', [])).toBe('add morocco to team 1');
        });

        it('replaces a single alias word', () => {
            const aliases = [{ alias: 'morocco', keyword: 'burako' }];
            expect(applyAliases('add morocco to team 1', aliases)).toBe('add burako to team 1');
        });

        it('replacement is case-insensitive', () => {
            const aliases = [{ alias: 'morocco', keyword: 'burako' }];
            expect(applyAliases('add Morocco to team 1', aliases)).toBe('add burako to team 1');
            expect(applyAliases('add MOROCCO to team 1', aliases)).toBe('add burako to team 1');
        });

        it('does not replace partial word matches', () => {
            const aliases = [{ alias: 'can', keyword: 'burako' }];
            expect(applyAliases('add canastra to team', aliases)).toBe('add canastra to team');
        });

        it('handles multi-word aliases', () => {
            const aliases = [{ alias: 'new york', keyword: 'canastra' }];
            expect(applyAliases('add new york to team', aliases)).toBe('add canastra to team');
        });

        it('processes longer aliases before shorter ones to prevent partial clobbering', () => {
            const aliases = [
                { alias: 'add new', keyword: 'set old' },
                { alias: 'add new stuff', keyword: 'zero old stuff' },
            ];
            expect(applyAliases('add new stuff to team', aliases)).toBe('zero old stuff to team');
        });

        it('applies multiple aliases in one pass', () => {
            const aliases = [
                { alias: 'morocco', keyword: 'burako' },
                { alias: 'canada', keyword: 'canastra' },
            ];
            expect(applyAliases('add morocco and canada to team', aliases))
                .toBe('add burako and canastra to team');
        });

        describe('fuzzy fallback for speech-recognition spelling variants', () => {
            it('replaces a word whose spelling differs by 1 character from the alias (5+ char aliases only)', () => {
                // 'morroco' (alias, double-r single-c) vs 'Morocco' (recognition returns standard single-r double-c)
                // Levenshtein distance = 2, threshold = max(2, floor(7*0.35)) = 2 — should match
                const aliases = [{ alias: 'morroco', keyword: 'burako' }];
                expect(applyAliases('add Morocco to team 2', aliases)).toBe('add burako to team 2');
            });

            it('does not apply fuzzy matching to aliases shorter than 5 characters', () => {
                // 'can' (3 chars) fuzzy against 'cane' (distance 1) — must NOT replace due to length guard
                const aliases = [{ alias: 'can', keyword: 'burako' }];
                expect(applyAliases('add cane to team', aliases)).toBe('add cane to team');
            });

            it('does not replace words whose distance exceeds the threshold', () => {
                // 'morroco' vs 'burako': distance ≈ 5 — well above threshold of 2
                const aliases = [{ alias: 'morroco', keyword: 'replaced' }];
                expect(applyAliases('add burako to team 2', aliases)).toBe('add burako to team 2');
            });

            it('exact match takes priority over fuzzy match', () => {
                // 'morocco' exactly matches 'Morocco' via case-insensitive exact path;
                // the fuzzy pass is never reached
                const aliases = [{ alias: 'morocco', keyword: 'burako' }];
                expect(applyAliases('add Morocco to team 2', aliases)).toBe('add burako to team 2');
            });
        });
    });

    describe('voice aliases — parseVoiceCommand with aliases', () => {
        const aliases = [{ alias: 'morocco', keyword: 'burako' }];

        it('resolves a misheard element name via an alias', () => {
            const result = parseVoiceCommand('add morocco to team 1', elements, teams, aliases);
            expect(result).toEqual({
                type: 'element',
                action: 'add',
                elementId: 1,
                teamId: 10,
                quantity: 1,
            });
        });

        it('resolves a misheard save phrase via alias substitution', () => {
            const savePhraseAlias = [{ alias: 'save now', keyword: 'save round' }];
            const result = parseVoiceCommand('save now', elements, teams, savePhraseAlias);
            expect(result).toEqual({ type: 'save' });
        });

        it('falls back to unknown when alias keyword is also unrecognised', () => {
            const badAlias = [{ alias: 'morocco', keyword: 'totallymadeup' }];
            const result = parseVoiceCommand('add morocco to team 1', elements, teams, badAlias);
            expect(result.type).toBe('unknown');
        });

        it('works correctly with an empty aliases array', () => {
            const result = parseVoiceCommand('add burako to team 1', elements, teams, []);
            expect(result).toEqual({
                type: 'element',
                action: 'add',
                elementId: 1,
                teamId: 10,
                quantity: 1,
            });
        });
    });
});
