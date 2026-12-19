export function InsertHere({ size = 20, label = 'insert here', className = '' }: { size?: number; label?: string; className?: string }) {
  return (
    <img
      className={`insert-here ${className}`}
      src="/Images/pixel-knight-pixel-art-knight-in-shining-armor-e6PTmhWu_t.png"
      alt={label}
      width={size}
      height={size}
    />
  );
}
