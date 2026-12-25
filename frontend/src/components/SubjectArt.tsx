export function subjectVisual(name: string) {
  if (/database|data management|sql/i.test(name)) return { image: 'database', tone: 'teal' };
  if (/artificial intelligence|machine learning|neural|robot/i.test(name)) return { image: 'intelligence', tone: 'pink' };
  if (/digital signal|circuit|electronics|physics/i.test(name)) return { image: 'signals', tone: 'amber' };
  if (/software engineering|architecture|design|development/i.test(name)) return { image: 'engineering', tone: 'violet' };
  return { image: 'systems', tone: 'blue' };
}

export function SubjectArt({ image, className = '', eager = false }: {
  image: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <img src={`/art/${image}.svg`} alt="" width="360" height="190"
      loading={eager ? 'eager' : 'lazy'} decoding="async" className={`subject-art ${className}`} />
  );
}

export function eventVisual(category: string) {
  if (/tech|hackathon|engineering/i.test(category)) return 'systems';
  if (/research|workshop/i.test(category)) return 'intelligence';
  if (/sport|award|career/i.test(category)) return 'achievement';
  return 'campus-event';
}
