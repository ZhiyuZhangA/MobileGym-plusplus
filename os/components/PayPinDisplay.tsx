type PayPinDisplayProps = {
  value: string;
  boxed?: boolean;
};

/** Display progress only. Payment digits come from the in-app keypad. */
export function PayPinDisplay({ value, boxed }: PayPinDisplayProps) {
  return (
    <div role="group" aria-label="payment password" className="flex w-full justify-center gap-2">
      {Array.from({ length: 6 }, (_, index) => (
        <span key={index} className={boxed
          ? 'grid h-12 w-12 place-items-center rounded-lg bg-white text-xl ' + (index === value.length ? 'ring-1 ring-blue-500' : '')
          : 'flex h-10 w-10 items-center justify-center border-b-2 border-[#555] text-xl'}>
          {value[index] ? '●' : ''}
        </span>
      ))}
    </div>
  );
}
