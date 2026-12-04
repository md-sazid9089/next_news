'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import styles from './Tabs.module.css';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * Accessible tabs following the WAI-ARIA pattern. The reference places two
 * tabs in the outer thirds of a three-column pill track with a sliding
 * white indicator; `slots` reproduces that geometry.
 */
export function Tabs({ items, slots = 3 }: { items: TabItem[]; slots?: number }) {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // Tabs occupy the first and last slots of the track, matching the reference.
  const slotFor = (index: number) => (items.length === 2 && slots === 3 ? index * 2 : index);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else return;
    event.preventDefault();
    setActive(next);
    refs.current[next]?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        className={styles.track}
        style={{ gridTemplateColumns: `repeat(${slots}, 1fr)` }}
      >
        <span
          className={styles.indicator}
          aria-hidden="true"
          style={{ width: `calc((100% - 12px) / ${slots})`, transform: `translateX(${slotFor(active) * 100}%)` }}
        />
        {items.map((item, index) => (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            role="tab"
            type="button"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={active === index}
            aria-controls={`${baseId}-panel-${item.id}`}
            tabIndex={active === index ? 0 : -1}
            className={styles.tab}
            style={{ gridColumn: slotFor(index) + 1 }}
            onClick={() => setActive(index)}
            onKeyDown={(e) => onKeyDown(e, index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${baseId}-panel-${item.id}`}
          aria-labelledby={`${baseId}-tab-${item.id}`}
          hidden={active !== index}
          className={styles.panel}
        >
          {item.content}
        </div>
      ))}
    </div>
  );
}
