import { useEffect } from 'react';

/** Shown instead of the picture: a wrong scene must not turn into a strange one. */
export function ProblemList({ problems }: { problems: string[] }) {
  useEffect(() => {
    console.error(`Сцена описана с ошибками:\n${problems.join('\n')}`);
  }, [problems]);
  return (
    <div
      role="alert"
      style={{ padding: 24, font: '16px/1.5 system-ui, sans-serif', color: '#17264a', background: '#fff', minHeight: '100%' }}
    >
      <b>Сцена описана с ошибками</b>
      <ul>
        {problems.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </div>
  );
}
