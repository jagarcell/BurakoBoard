import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import GameOverviewButton from '@/Components/GameOverviewButton';

describe('GameOverviewButton', () => {
    it('renders an accessible button with the eye icon', () => {
        render(<GameOverviewButton onClick={vi.fn()} />);

        expect(screen.getByRole('button', { name: 'Show game overview' })).toBeInTheDocument();
    });

    it('calls onClick when activated', () => {
        const onClick = vi.fn();
        render(<GameOverviewButton onClick={onClick} />);

        fireEvent.click(screen.getByRole('button', { name: 'Show game overview' }));

        expect(onClick).toHaveBeenCalledTimes(1);
    });
});
