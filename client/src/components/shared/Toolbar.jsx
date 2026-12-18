import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export function Toolbar({ children }) {
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {children}
    </div>
  );
}

// Debounced so typing does not send a request per keystroke.
export function SearchInput({ label, value, onChange }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => {
    const id = setTimeout(() => text.trim() !== (value ?? '') && onChange(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text, value, onChange]);
  return (
    <div className="relative w-full sm:w-72">
      <Search
        className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="pl-8"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}
