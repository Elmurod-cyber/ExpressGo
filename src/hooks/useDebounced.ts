import { useEffect, useState } from "react";

export function useDebounced<T>(value: T, ms = 160): T {
  const [next, setNext] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setNext(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return next;
}
