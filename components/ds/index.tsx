"use client";

/**
 * Flockence shared page parts (Flockence 2.0 Phase 5c, directive §51–§53). Each one renders the design-system classes
 * that already exist in app/styles/components.css (.ds-page-header, .ds-empty, .ds-error, .ds-field, .ds-table) and,
 * for the drawer, the existing native <dialog className="ui-dialog"> pattern. There is no second look for the same
 * thing: a page that needs a header, an empty state, a field, a table or a drawer uses these.
 */
import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { NOT_KNOWN, NOT_KNOWN_LABEL, isNotKnown } from "@/lib/ds-format.mjs";
import { ariaSort, nextSort, sortRows, type SortDirection, type SortState, type SortValue } from "@/lib/table-sort.mjs";

/** Page title, one-line description and the page's main actions (kept together, with a gap between buttons). */
export function PageHeader({ title, description, actions, level = 1 }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; level?: 1 | 2 }) {
  const Heading = level === 1 ? "h1" : "h2";
  return <header className="ds-page-header">
    <div><Heading>{title}</Heading>{description && <p>{description}</p>}</div>
    {actions && <div className="ds-actions">{actions}</div>}
  </header>;
}

/** Nothing recorded yet: says what is missing and, where it helps, the one action that fills it. */
export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return <div className="ds-empty" role="status"><strong>{title}</strong>{children && <span>{children}</span>}{action}</div>;
}

/** Something failed: what happened, and a retry when one makes sense. Announced to screen readers. */
export function ErrorState({ title = "This could not be loaded", children, onRetry }: { title?: ReactNode; children?: ReactNode; onRetry?: () => void }) {
  return <div className="ds-error" role="alert"><strong>{title}</strong>{children && <span>{children}</span>}
    {onRetry && <button type="button" className="button" onClick={onRetry}>Try again</button>}</div>;
}

/**
 * A labelled form control (directive §52): visible label, the unit right next to the control, a hint and an error that
 * the control points at (aria-describedby, aria-invalid). Pass exactly one input, select or textarea as the child.
 */
export function FormField({ label, hint, error, unit, required, children }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; unit?: ReactNode; required?: boolean; children: ReactElement }) {
  const id = useId();
  const control = Children.only(children);
  const describedBy = [hint ? id + "-hint" : "", error ? id + "-error" : ""].filter(Boolean).join(" ") || undefined;
  const props = control.props as { id?: string; "aria-describedby"?: string };
  const controlId = props.id ?? id + "-control";
  const wired = isValidElement(control)
    ? cloneElement(control as ReactElement<Record<string, unknown>>, {
      id: controlId,
      "aria-describedby": [props["aria-describedby"], describedBy].filter(Boolean).join(" ") || undefined,
      "aria-invalid": error ? true : undefined,
      ...(required ? { required: true } : {}),
    })
    : control;
  return <div className="ds-field">
    <label htmlFor={controlId}>{label}{required && <span aria-hidden="true"> *</span>}</label>
    {unit ? <span className="ds-field-control">{wired}<span className="ds-field-unit">{unit}</span></span> : wired}
    {hint && <span className="ds-field-hint" id={id + "-hint"}>{hint}</span>}
    {error && <span className="ds-field-error" id={id + "-error"} role="alert">{error}</span>}
  </div>;
}

/**
 * Directive §52: "Place units next to numerical controls." The unit (birds, eggs, m, °) sits right after the box, inside
 * the field's label, so "3" is never read as 3 what. Same look as FormField's unit.
 */
export function Unit({ unit, children }: { unit: ReactNode; children: ReactElement }) {
  return <span className="ds-field-control">{children}<span className="ds-field-unit">{unit}</span></span>;
}

export type Column<Row> = {
  key: string;
  header: ReactNode;
  /** The cell's content. null or undefined shows "—" with "Not known" for screen readers, never 0. */
  cell: (row: Row) => ReactNode;
  /** Right-aligned, tabular figures (directive §53: aligned numerical columns). */
  numeric?: boolean;
  /** This column names the row (rendered as a row header for screen readers). */
  rowHeader?: boolean;
  /** The value this column sorts by. Leave it out for a column that should not sort. */
  sortValue?: (row: Row) => SortValue;
};

/**
 * One table design (directive §53): caption, clear headers, fine dividers, aligned numbers, "Not known" for missing
 * values, an empty state instead of an empty table, an optional totals row, and a horizontal scroll region on small
 * screens that keyboard users can scroll too.
 */
export function DataTable<Row>({ caption, columns, rows, rowKey, empty, footer, captionHidden = false }: {
  caption: string; columns: Column<Row>[]; rows: Row[]; rowKey: (row: Row, index: number) => string;
  empty?: ReactNode; footer?: ReactNode; captionHidden?: boolean;
}) {
  const sorting = useTableSort(rows, Object.fromEntries(columns.filter((c) => c.sortValue).map((c) => [c.key, c.sortValue!])));
  if (rows.length === 0) return <>{empty ?? <EmptyState title="Nothing recorded yet" />}</>;
  const cell = (value: ReactNode) => isNotKnown(value) ? <span title={NOT_KNOWN_LABEL}><span aria-hidden="true">{NOT_KNOWN}</span><span className="sr-only">{NOT_KNOWN_LABEL}</span></span> : value;
  return <div className="ds-table-wrap" role="region" aria-label={caption} tabIndex={0}>
    <table className="ds-table">
      <caption className={captionHidden ? "sr-only" : "ds-table-caption"}>{caption}</caption>
      <thead><tr>{columns.map((c) => c.sortValue
        ? <SortHeader key={c.key} sorting={sorting} column={c.key} numeric={c.numeric}>{c.header}</SortHeader>
        : <th key={c.key} scope="col" className={c.numeric ? "num" : undefined}>{c.header}</th>)}</tr></thead>
      <tbody>{sorting.rows.map((row, i) => <tr key={rowKey(row, i)}>{columns.map((c) => c.rowHeader
        ? <th key={c.key} scope="row" className={c.numeric ? "num" : undefined}>{cell(c.cell(row))}</th>
        : <td key={c.key} className={c.numeric ? "num" : undefined}>{cell(c.cell(row))}</td>)}</tr>)}</tbody>
      {footer && <tfoot>{footer}</tfoot>}
    </table>
  </div>;
}

export type TableSorting<Row> = { rows: Row[]; sort: SortState; press: (column: string, first: SortDirection) => void };

/**
 * Sorting for a table of records that are all on the page (directive §53). Rows come back in the server's order until a
 * header is pressed; values that are not known stay at the bottom either way. Use it only when the page holds the
 * whole list: a list the server cuts short must say so next to the table.
 */
export function useTableSort<Row>(rows: Row[], values: Record<string, (row: Row) => SortValue>, initial: SortState = null): TableSorting<Row> {
  const [sort, setSort] = useState<SortState>(initial);
  const value = sort ? values[sort.key] : undefined;
  return {
    rows: sort && value ? sortRows(rows, value, sort.direction) : rows,
    sort,
    press: (column, first) => setSort((current) => nextSort(current, column, first)),
  };
}

/** A column header that sorts: the whole label is the button, the arrow shows the direction, aria-sort tells screen readers. */
export function SortHeader<Row>({ sorting, column, numeric, first, children }: { sorting: TableSorting<Row>; column: string; numeric?: boolean; first?: SortDirection; children: ReactNode }) {
  const state = ariaSort(sorting.sort, column);
  return <th scope="col" className={numeric ? "num" : undefined} aria-sort={state}>
    <button type="button" className="ds-sort" onClick={() => sorting.press(column, first ?? (numeric ? "desc" : "asc"))}>
      {children}<span className="ds-sort-icon" aria-hidden="true">{state === "ascending" ? "▲" : state === "descending" ? "▼" : "↕"}</span>
    </button>
  </th>;
}

export type RowMenuItem = { label: string; onSelect: () => void; danger?: boolean };

/**
 * One consistent place for a row's rarely used actions (directive §53): a "More" button that opens a short list. The
 * row's everyday action and anything safety-critical stay visible beside it. Escape or a click elsewhere closes it and
 * focus goes back to the button. The list is fixed to the screen, so a table that scrolls sideways never cuts it off.
 */
export function RowMenu({ label, items }: { label: string; items: (RowMenuItem | false | null | undefined)[] }) {
  const shown = items.filter(Boolean) as RowMenuItem[];
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const id = useId();
  const close = (refocus: boolean) => { setPlace(null); if (refocus) button.current?.focus(); };
  useEffect(() => {
    if (!place) return;
    list.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const away = (e: Event) => { if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(true); } };
    const moved = () => close(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", moved);
    window.addEventListener("scroll", moved, true);
    return () => {
      document.removeEventListener("mousedown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", key);
      window.removeEventListener("resize", moved); window.removeEventListener("scroll", moved, true);
    };
  }, [place]);
  if (shown.length === 0) return null;
  const open = () => {
    const r = button.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom > 44 * shown.length + 16;
    setPlace({ position: "fixed", right: Math.max(8, window.innerWidth - r.right), ...(below ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }) });
  };
  return <span className="ds-row-menu">
    <button ref={button} type="button" className="button" aria-expanded={place !== null} aria-controls={id} onClick={() => (place ? close(false) : open())}>
      More<span className="sr-only"> actions for {label}</span><span className="ds-row-menu-caret" aria-hidden="true">▾</span>
    </button>
    {place && <div ref={list} id={id} className="ds-row-menu-list" style={place}>
      {shown.map((item) => <button key={item.label} type="button" className={item.danger ? "ds-row-menu-item is-danger" : "ds-row-menu-item"}
        onClick={() => { close(true); item.onSelect(); }}>{item.label}</button>)}
    </div>}
  </span>;
}

/**
 * A side panel for a short, focused form or detail (directive §52), built on the native <dialog> the app already uses
 * (focus is held inside, Escape closes, focus returns to the opener). On small screens it fills the width.
 */
export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className="ui-dialog ui-drawer" aria-labelledby={titleId}
    onCancel={(e) => { e.preventDefault(); onClose(); }}
    onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="ui-drawer-head"><h3 id={titleId}>{title}</h3><button type="button" className="icon-button" aria-label="Close" onClick={onClose}>✕</button></div>
    <div className="dialog-body">{children}</div>
    {footer && <div className="ds-actions ui-drawer-foot">{footer}</div>}
  </dialog>;
}
