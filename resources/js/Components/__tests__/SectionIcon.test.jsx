import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SectionIcon from '@/Components/SectionIcon';

describe('SectionIcon', () => {
    it('renders a distinct svg path for each supported section', () => {
        const names = ['home', 'game', 'teams', 'playerOrder', 'scoring', 'history'];
        const paths = names.map((name) => {
            const { container } = render(<SectionIcon name={name} />);
            return container.querySelector('path')?.getAttribute('d');
        });

        expect(paths.every(Boolean)).toBe(true);
        expect(new Set(paths).size).toBe(names.length);
    });
});
