import type { Child } from "hono/jsx";

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)\]]+)/g;

function inline(text: string): Child[] {
  const parts: Child[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, code, strong, label, link, address] = match;
    parts.push(text.slice(end, match.index));
    if (code) parts.push(<code>{code}</code>);
    else if (strong) parts.push(<strong>{strong}</strong>);
    else parts.push(<a href={link ?? address} target="_blank" rel="noopener noreferrer nofollow">{label ?? address}</a>);
    end = match.index + whole.length;
  }
  return [...parts, text.slice(end)];
}

const cells = (row: string) => row.replace(/^\||\|$/g, "").split("|").map((cell) => inline(cell.trim()));

function block(text: string): Child {
  const lines = text.split("\n");
  const heading = lines[0]!.match(/^(#{1,6})\s+(.*)/);
  if (heading) {
    const rest = lines.slice(1).join("\n").trim();
    return (
      <>
        {heading[1]!.length < 3 ? <h2>{inline(heading[2]!)}</h2> : <h3>{inline(heading[2]!)}</h3>}
        {rest && block(rest)}
      </>
    );
  }
  if (lines.length > 1 && lines[0]!.includes("|") && /^[\s|:-]+$/.test(lines[1]!)) {
    return (
      <div class="scroll">
        <table>
          <thead><tr>{cells(lines[0]!).map((cell) => <th>{cell}</th>)}</tr></thead>
          <tbody>{lines.slice(2).map((row) => <tr>{cells(row).map((cell) => <td>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  const first = lines.findIndex((line) => /^\s*([-*]|\d+[.)])\s+/.test(line));
  if (first >= 0) {
    const items: string[] = [];
    for (const line of lines.slice(first)) {
      const item = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/);
      if (item) items.push(item[1]!);
      else items[items.length - 1] += ` ${line.trim()}`;
    }
    const entries = items.map((item) => <li>{inline(item)}</li>);
    return (
      <>
        {first > 0 && <p>{inline(lines.slice(0, first).join(" "))}</p>}
        {/^\s*\d/.test(lines[first]!) ? <ol>{entries}</ol> : <ul>{entries}</ul>}
      </>
    );
  }
  return <p>{inline(lines.join(" "))}</p>;
}

export const Markdown = ({ text }: { text: string }) => (
  <div class="prose">
    {text.split(/```\w*\n?([\s\S]*?)```/).map((part, index) =>
      index % 2 ? (
        <pre>{part.trimEnd()}</pre>
      ) : (
        part.split(/\n\s*\n/).filter((entry) => entry.trim()).map((entry) => block(entry.trim()))
      ),
    )}
  </div>
);
