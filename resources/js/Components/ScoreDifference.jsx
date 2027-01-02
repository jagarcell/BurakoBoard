import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Displays the score gap and points toward the leading team.
 *
 * @param {Object} props
 * @param {{name: string, current_score: number}} props.firstTeam First displayed team.
 * @param {{name: string, current_score: number}} props.secondTeam Second displayed team.
 * @param {boolean} [props.responsive=false] Orient the arrow horizontally on wider screens.
 * @param {'uniform'|'asymmetric'} [props.radius='uniform'] Corner-radius variant for the difference rectangle.
 * @return {JSX.Element}
 */
export default function ScoreDifference({ firstTeam, secondTeam, responsive = false, radius = 'uniform' }) {
    const labelRef = useRef(null);
    const [triangleWidth, setTriangleWidth] = useState(null);
    const difference = Math.abs(firstTeam.current_score - secondTeam.current_score);
    const leader = firstTeam.current_score > secondTeam.current_score
        ? firstTeam
        : secondTeam.current_score > firstTeam.current_score ? secondTeam : null;
    const firstLeads = leader === firstTeam;
    const asymmetricRadiusClassName = leader === secondTeam
        ? 'rounded-[0.75rem_0.3rem_0.3rem_0.75rem]'
        : 'rounded-[0.3rem_0.75rem_0.75rem_0.3rem]';
    const radiusClassName = radius === 'asymmetric'
        ? responsive
            ? `rounded-xl sm:${asymmetricRadiusClassName}`
            : asymmetricRadiusClassName
        : 'rounded-xl';

    useLayoutEffect(() => {
        const width = labelRef.current.getBoundingClientRect().width;
        setTriangleWidth(`${(Math.round(width / 2) + 16) * 2}px`);
    }, []);

    const arrow = leader && triangleWidth && (
        <div
            aria-hidden="true"
            className={`flex justify-center ${firstLeads ? '-mb-px' : '-mt-px'} ${
                responsive ? (firstLeads ? 'sm:items-center sm:mb-0 sm:-mr-px' : 'sm:items-center sm:mt-0 sm:-ml-px') : ''
            }`}
        >
            {responsive ? (
                <div
                    className={`h-6 w-[var(--triangle-width)] bg-indigo-50 dark:bg-indigo-900 sm:h-[var(--triangle-width)] sm:w-6 ${
                        firstLeads
                            ? '[clip-path:polygon(50%_0%,0%_100%,100%_100%)] sm:[clip-path:polygon(0%_50%,100%_0%,100%_100%)]'
                            : '[clip-path:polygon(0%_0%,100%_0%,50%_100%)] sm:[clip-path:polygon(0%_0%,100%_50%,0%_100%)]'
                    }`}
                    style={{ '--triangle-width': triangleWidth }}
                />
            ) : (
                <div
                    className="bg-indigo-50 dark:bg-indigo-900"
                    style={{
                        width: triangleWidth,
                        height: '1.5rem',
                        clipPath: firstLeads
                            ? 'polygon(50% 0%, 0% 100%, 100% 100%)'
                            : 'polygon(0% 0%, 100% 0%, 50% 100%)',
                    }}
                />
            )}
        </div>
    );

    return (
        <div aria-label="Score difference" className={responsive ? 'flex flex-col sm:flex-row sm:items-stretch' : undefined}>
            {firstLeads && arrow}
            <div className={`${radiusClassName} px-6 py-3 text-center ${responsive ? 'sm:flex sm:flex-col sm:justify-center' : ''} ${leader ? 'bg-indigo-50 dark:bg-indigo-900' : 'bg-slate-50 dark:bg-slate-800'}`}>
                <p ref={labelRef} className={`w-fit mx-auto text-xs font-semibold uppercase tracking-[0.25em] ${leader ? 'text-indigo-400' : 'text-slate-400'}`}>
                    Difference
                </p>
                <p className={`text-lg font-bold ${leader ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-200'}`}>
                    {difference}
                </p>
                <span className="sr-only">{leader ? `${leader.name} leads` : 'Scores are tied'}</span>
            </div>
            {leader && !firstLeads && arrow}
        </div>
    );
}
