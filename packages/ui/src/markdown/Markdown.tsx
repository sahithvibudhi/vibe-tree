import React, { useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';

interface MarkdownProps {
  text: string;
  openUrl: (url: string) => void;
}

const WEB_URL = /^https?:\/\//i;

const heading = 'mt-5 text-[15px] font-semibold leading-6';
const subheading = 'mt-4 font-semibold';
const cell = 'border-b px-3 py-1.5 align-top';

const ELEMENTS: Components = {
  h1: ({ children }) => <h3 className={heading}>{children}</h3>,
  h2: ({ children }) => <h3 className={heading}>{children}</h3>,
  h3: ({ children }) => <h4 className={subheading}>{children}</h4>,
  h4: ({ children }) => <h4 className={subheading}>{children}</h4>,
  h5: ({ children }) => <h4 className={subheading}>{children}</h4>,
  h6: ({ children }) => <h4 className={subheading}>{children}</h4>,
  p: ({ children }) => <p className="mt-3">{children}</p>,
  ul: ({ children, className }) => (
    <ul
      className={`mt-2 space-y-1 ${
        className?.includes('contains-task-list') ? 'pl-1' : 'list-disc pl-5'
      }`}
    >
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol start={start} className="mt-2 list-decimal space-y-1 pl-6">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="marker:text-muted-foreground [&>p]:mt-1">{children}</li>,
  input: ({ checked }) => (
    <input type="checkbox" checked={checked} disabled className="mr-1 align-[-2px] accent-ring" />
  ),
  blockquote: ({ children }) => (
    <blockquote className="mt-3 border-l-2 border-input pl-3 text-muted-foreground [&>:first-child]:mt-0">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>
  ),
  pre: ({ children }) => (
    <pre
      tabIndex={0}
      className="mt-3 overflow-x-auto rounded-md bg-muted px-3 py-2.5 leading-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&>code]:p-0"
    >
      {children}
    </pre>
  ),
  hr: () => <hr className="mt-4" />,
  table: ({ children }) => (
    <div className="mt-3 overflow-x-auto">
      <table className="border-collapse border-t">{children}</table>
    </div>
  ),
  th: ({ children, style }) => (
    <th style={style} className={`${cell} text-left font-semibold`}>
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className={cell}>
      {children}
    </td>
  ),
  // Loading a picture would tell its server that the reply was read
  img: ({ alt, src }) => <span title={src}>{alt || src}</span>
};

/** Text an agent wrote. HTML in it shows as text, and links only open through `openUrl` */
export const Markdown: React.FC<MarkdownProps> = ({ text, openUrl }) => {
  // Screens render again with every agent update, and parsing a long reply is slow
  const content = useMemo(
    () => (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{ ...ELEMENTS, a: (link) => <WebLink {...link} openUrl={openUrl} /> }}
      >
        {text}
      </ReactMarkdown>
    ),
    [text, openUrl]
  );
  return (
    <div className="select-text break-words text-sm leading-relaxed [&>:first-child]:mt-0">
      {content}
    </div>
  );
};

interface WebLinkProps extends Pick<MarkdownProps, 'openUrl'> {
  href?: string;
  children?: React.ReactNode;
}

const WebLink: React.FC<WebLinkProps> = ({ href, children, openUrl }) => {
  if (!href || !WEB_URL.test(href)) return <span title={href || undefined}>{children}</span>;
  return (
    <a
      href={href}
      title={href}
      draggable={false}
      onClick={(event) => {
        event.preventDefault();
        openUrl(href);
      }}
      // A middle click would open the page in a window of the desktop app
      onAuxClick={(event) => event.preventDefault()}
      className="rounded-sm text-ring underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </a>
  );
};
