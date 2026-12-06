# Components: atomic design

Screens are built from small pieces upwards. A piece may only use pieces from
the levels **below** it, never above.

| Level | Folder | What lives here |
|---|---|---|
| Primitives | `ui/` | shadcn/ui components (Button, Card, Badge, Select, Sheet...). Added with `npx shadcn@latest add <name>`. Styled by the theme in `app/globals.css`. No app logic. |
| Atoms | `atoms/` | The smallest pieces of our app: a code chip, a status badge, the brand mark. |
| Molecules | `molecules/` | A few atoms working together: a stat tile, a page header, an empty state. Take data through props; never call `lib/data`. |
| Organisms | `organisms/` | Whole sections that read demo data through `lib/data` and `useData`: the sidebar, the top bar, dashboard panels, the role picker. |
| Templates | `templates/` | Page frames: the app shell, the loading skeleton, the permission guard. |
| Pages | `app/` | Routes. They put templates and organisms together and hold almost no markup. |
