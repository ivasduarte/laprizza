import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// The page already has the h1. react-markdown never renders raw HTML, so the text is safe.
const COMPONENTS = {
  h1: 'h2',
  h2: 'h3',
  h3: 'h4',
  table: ({ children }) => (
    <div className="entity-table-scroll">
      <table>{children}</table>
    </div>
  ),
};

/** Markdown text of a Privacy Policy version. */
export default function PolicyText({ children }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
      {children}
    </Markdown>
  );
}
