import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import ScoreDifference from '@/Components/ScoreDifference';

describe('ScoreDifference', () => {
    const firstTeam = { name: 'Red Team', current_score: 350 };
    const secondTeam = { name: 'Blue Team', current_score: 120 };

    it('points to the first team and switches to the second as scores change', () => {
        const { rerender } = render(<ScoreDifference firstTeam={firstTeam} secondTeam={secondTeam} responsive />);
        const difference = screen.getByRole('generic', { name: 'Score difference' });

        expect(difference).toHaveTextContent('230');
        expect(within(difference).getByText('Red Team leads')).toBeInTheDocument();
        expect(difference.firstChild).toHaveAttribute('aria-hidden', 'true');
        expect(difference.firstChild).toHaveClass('-mb-px', 'sm:mb-0', 'sm:-mr-px');
        expect(within(difference).getByText('Difference').parentElement).toHaveClass('rounded-xl');
        expect(difference.firstChild.firstChild).toHaveClass(
            '[clip-path:polygon(50%_0%,0%_100%,100%_100%)]',
            'sm:[clip-path:polygon(0%_50%,100%_0%,100%_100%)]',
        );

        rerender(<ScoreDifference firstTeam={firstTeam} secondTeam={{ ...secondTeam, current_score: 500 }} responsive />);
        expect(difference).toHaveTextContent('150');
        expect(within(difference).getByText('Blue Team leads')).toBeInTheDocument();
        expect(difference.lastChild).toHaveAttribute('aria-hidden', 'true');
        expect(difference.lastChild).toHaveClass('-mt-px', 'sm:mt-0', 'sm:-ml-px');
        expect(difference.lastChild.firstChild).toHaveClass(
            '[clip-path:polygon(0%_0%,100%_0%,50%_100%)]',
            'sm:[clip-path:polygon(0%_0%,100%_50%,0%_100%)]',
        );

        rerender(<ScoreDifference firstTeam={firstTeam} radius="asymmetric" secondTeam={secondTeam} responsive />);
        expect(within(difference).getByText('Difference').parentElement).toHaveClass(
            'rounded-xl',
            'sm:rounded-[0.3rem_0.75rem_0.75rem_0.3rem]',
        );

        rerender(
            <ScoreDifference
                firstTeam={firstTeam}
                radius="asymmetric"
                secondTeam={{ ...secondTeam, current_score: 500 }}
                responsive
            />,
        );
        expect(within(difference).getByText('Difference').parentElement).toHaveClass(
            'rounded-xl',
            'sm:rounded-[0.75rem_0.3rem_0.3rem_0.75rem]',
        );
    });

    it('shows a neutral zero without an arrow when scores are tied', () => {
        render(<ScoreDifference firstTeam={firstTeam} secondTeam={{ ...secondTeam, current_score: 350 }} responsive />);
        const difference = screen.getByRole('generic', { name: 'Score difference' });

        expect(difference).toHaveTextContent('0');
        expect(within(difference).getByText('Scores are tied')).toBeInTheDocument();
        expect(difference.querySelector('[aria-hidden="true"]')).not.toBeInTheDocument();
    });

    it('calculates the absolute difference for negative scores', () => {
        render(<ScoreDifference firstTeam={{ ...firstTeam, current_score: -50 }} secondTeam={secondTeam} />);

        expect(screen.getByRole('generic', { name: 'Score difference' })).toHaveTextContent('170');
        expect(screen.getByText('Blue Team leads')).toBeInTheDocument();
    });

    it('overlaps the arrow vertically in the non-responsive Teams layout', () => {
        const { rerender } = render(<ScoreDifference firstTeam={firstTeam} secondTeam={secondTeam} />);
        const difference = screen.getByRole('generic', { name: 'Score difference' });

        expect(difference.firstChild).toHaveClass('-mb-px');
        rerender(<ScoreDifference firstTeam={firstTeam} secondTeam={{ ...secondTeam, current_score: 500 }} />);
        expect(difference.lastChild).toHaveClass('-mt-px');
    });
});
