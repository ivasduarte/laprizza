import PizzaIllustration from './pizza-illustration.jsx';

/**
 * Branded empty state: the line-art pizza, a short text and, when there is one, the action
 * that gets the user out of it (e.g. "Clear search and filters"). role="status" so a search
 * that returns nothing is announced.
 */
export default function EmptyState({ text, action = null, seed = 'empty' }) {
  return (
    <div className="empty-state" role="status">
      <PizzaIllustration seed={seed} className="empty-state-art" />
      <p>{text}</p>
      {action}
    </div>
  );
}
