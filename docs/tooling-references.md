# Mobile and motion tooling references

Checked 28 November 2026 against official documentation. Spendwise currently uses a Python FastAPI backend and a vanilla JavaScript UI; real shadcn components require a compatible React frontend rather than CSS-only imitation. The official Vite guide supports React/TypeScript and Tailwind with a `components.json` registry configuration. [1]

Motion supports both JavaScript and React. The npm `motion` package is the animation runtime. The separate `motion-ai` installer configures animation documentation/skills and a hosted MCP server for coding agents; it is not an application runtime and does not automatically animate the application. The free features can be used without a Motion+ purchase. [2] [3]

The exact `npx @animate-ui/cli@latest animate all` command is officially supported. It requires Node 22.12 or later, locates installed shadcn components through `components.json`, replaces supported primitive imports in place, and removes CSS animation classes that would compete with Motion. A dry-run can be used before the write. Components with no supported primitive are not animated merely by running the command. Runtime packages include `@animate-ui/react`, Motion, and the chosen primitive library. [4] [5]

An installable PWA can reuse this Python backend and a web UI. A native React Native app is a separate implementation/build surface; DOM-based shadcn and web Motion components are not a native UI. Phone installation requires the appropriate HTTPS origin and browser support, and native release artifacts must be distinguished from web preview or Expo Go. The user's mobile delivery choice is pending; it is not assumed approved.

## References

The sources are [shadcn's Vite guide][1], [Motion quick-start][2], [Motion AI Kit][3], [Animate UI CLI][4], and [Animate UI installation][5].

[1]: https://ui.shadcn.com/docs/installation/vite "shadcn UI Vite installation"
[2]: https://motion.dev/docs/quick-start "Motion animation quick-start"
[3]: https://motion.dev/docs/ai-kit "Motion AI Kit documentation"
[4]: https://animate-ui.com/docs/cli "Animate UI CLI commands and compatibility"
[5]: https://animate-ui.com/docs/installation "Animate UI installation"

## Additional user-supplied visual reference

The user added [Bklit](https://bklit.com/) on 28 November 2026 as the reference for engineered charts and data visualization. It is a visual/component direction, not authorization to install analytics or collect user-interface telemetry. Personal finance charts must continue to use only the authenticated user's own records, with explicit cached/offline freshness and estimate labels.

Bklit's official site identifies it as an open-source React chart library using d3, Motion and Tailwind 4, with composable charts and inline KPI sparklines distributed through shadcn. Its install guide uses `npx shadcn@latest add @bklit/area-chart` and the registry namespace `@bklit`; its theme API uses `--chart-*` CSS custom properties and shares the application's shadcn tooltip/surface tokens. These are real compatible components for a React web/PWA frontend, not just screenshot inspiration. [6] [7] [8]

The Bklit sources are [the supplied homepage][6], [installation][7], and [theming][8].

[6]: https://bklit.com/ "Bklit chart and data visualization components"
[7]: https://bklit.com/docs/installation "Bklit shadcn registry installation"
[8]: https://bklit.com/docs/theming "Bklit chart palettes and CSS theme tokens"
