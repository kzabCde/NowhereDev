// Deterministic vector concept art: no external requests, WebGL, or animation loop.
const TAU = Math.PI * 2;
const sequence = (n: number) => Array.from({ length: n }, (_, i) => i);
const path = (n: number, point: (t: number) => [number, number]) =>
  sequence(n + 1).map((i) => {
    const [x, y] = point(i / n);
    return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");

function Artwork({ slug }: { slug: string }) {
  switch (slug) {
    case "fluid":
      return <g fill="none" stroke="currentColor" strokeWidth="1.1">
        {sequence(19).map((i) => <path key={i} opacity={0.24 + i * 0.033} d={path(120, (t) => {
          const a = t * TAU;
          const r = 55 + i * 5.5 + 23 * Math.sin(3 * a + i * 0.15);
          return [240 + r * Math.cos(a) * 1.25, 150 + r * Math.sin(a) * 0.72];
        }) + " Z"} />)}
      </g>;
    case "formula":
      return <g fill="none" stroke="currentColor" strokeWidth=".85">
        {sequence(13).map((i) => <path key={i} opacity={0.36 + i * 0.04} d={path(240, (t) => {
          const a = t * TAU;
          return [240 + (175 - i * 4) * Math.sin(3 * a + i * 0.08), 150 + (114 - i * 2) * Math.sin(5 * a)];
        })} />)}
      </g>;
    case "typography":
      return <g fill="none" stroke="currentColor" fontSize="100" fontFamily="monospace" fontWeight="700" textAnchor="middle">
        {sequence(4).map((i) => <text key={i} x="240" y={114 + i * 30} opacity={0.3 + i * 0.2} strokeWidth="1.2" fill={i === 3 ? "currentColor" : "none"}>TYPE.</text>)}
      </g>;
    case "particles":
      return <g fill="currentColor">
        {sequence(280).map((i) => {
          const u = (i + 0.5) / 280;
          const a = i * 2.3999632297;
          const r = Math.sqrt(1 - (1 - 2 * u) ** 2);
          const z = r * Math.sin(a);
          return <circle key={i} cx={240 + 155 * r * Math.cos(a)} cy={150 + 112 * (1 - 2 * u)} r={1.1 + (z + 1) * 0.75} opacity={0.25 + (z + 1) * 0.34} />;
        })}
      </g>;
    case "audio":
      return <g stroke="currentColor" fill="none" strokeWidth="1.6">
        <path d="M40 150H440" opacity=".25" />
        {sequence(67).map((i) => {
          const envelope = Math.sin(Math.PI * i / 66);
          const height = 8 + 104 * envelope * Math.abs(Math.sin(i * 0.49) * Math.cos(i * 0.16));
          const x = 42 + i * 6;
          return <path key={i} d={`M${x} ${150 - height}V${150 + height}`} opacity={0.45 + envelope * 0.5} />;
        })}
      </g>;
    case "gravity":
      return <g stroke="currentColor" fill="none" strokeWidth="1.5">
        <path d="M62 250L240 198L420 250L240 286Z M62 250V82 M420 250V82 M240 198V32" opacity=".35" strokeDasharray="5 7" />
        <circle cx="155" cy="99" r="32" /><circle cx="337" cy="157" r="46" />
        <path d="M201 108L253 83L304 109L251 134Z M201 108V165L251 191L304 165V109 M251 134V191" />
        <path d="M155 139V194 M147 185L155 194L163 185 M337 211V248 M329 239L337 248L345 239" opacity=".6" />
        <ellipse cx="155" cy="248" rx="33" ry="8" opacity=".35" /><ellipse cx="337" cy="260" rx="48" ry="9" opacity=".35" />
      </g>;
    case "shader":
      return <g stroke="currentColor" fill="none">
        <circle cx="240" cy="150" r="108" strokeWidth="1.8" />
        {sequence(17).map((i) => {
          const a = (i + 1) / 18 * Math.PI;
          return <ellipse key={i} cx="240" cy="150" rx={Math.max(1, 108 * Math.sin(a))} ry="108" opacity={0.18 + 0.5 * Math.sin(a)} transform="rotate(37 240 150)" />;
        })}
        {sequence(12).map((i) => {
          const a = (i + 1) / 13 * Math.PI;
          return <ellipse key={i} cx={240 + 108 * Math.cos(a)} cy="150" rx="4" ry={108 * Math.sin(a)} transform="rotate(37 240 150)" opacity=".4" />;
        })}
      </g>;
    case "neural": {
      const layers = [3, 5, 4, 2];
      const nodes = layers.map((n, l) => sequence(n).map((i) => ({ x: 84 + 104 * l, y: 150 + (i - (n - 1) / 2) * 44 })));
      return <g stroke="currentColor" strokeWidth="1">
        {nodes.slice(0, -1).map((layer, l) => layer.flatMap((a, i) => nodes[l + 1].map((b, j) => <path key={`${l}-${i}-${j}`} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} opacity={0.12 + ((i + j) % 4) * 0.12} />)))}
        {nodes.flatMap((layer, l) => layer.map((n, i) => <circle key={`${l}-${i}`} cx={n.x} cy={n.y} r="8" fill="#101315" strokeWidth="1.8" />))}
      </g>;
    }
    default:
      return <g stroke="currentColor" fill="none" opacity=".6"><circle cx="240" cy="150" r="75" /><path d="M130 150H350M240 40V260" /></g>;
  }
}
export default function ExperimentArtwork({ slug }: { slug: string }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 480 300" className="block h-full w-full" preserveAspectRatio="xMidYMid meet">
    <g stroke="currentColor" opacity=".08" strokeWidth=".7">
      {sequence(13).map((i) => <path key={`x${i}`} d={`M${i * 40} 0V300`} />)}
      {sequence(8).map((i) => <path key={`y${i}`} d={`M0 ${i * 40}H480`} />)}
    </g>
    <g opacity=".45" stroke="currentColor" fill="none"><path d="M16 32V16H32M448 16H464V32M16 268V284H32M448 284H464V268" /></g>
    <Artwork slug={slug} />
  </svg>;
}
