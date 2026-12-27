# Design System

## Foundation

The UI is built on top of **shadcn/ui** as the base component library, with Tailwind CSS v4 tokens initialized in `apps/app/src/styles.css` and `apps/app/components.json`. Tokens use only the light palette from `DESIGN.md` (Linen background, Parchment surfaces, Powder Blue accent).

## Rules

- Use shadcn/ui primitives as the default starting point for new UI components.
- Extend or compose shadcn/ui components instead of creating one-off patterns.
- Keep component APIs small, typed, and reusable.
- Place UI components inside `apps/app` while there is only one web app; do not create a shared UI package until a second UI surface exists.
- Ensure every component is accessible, responsive, and consistent with `DESIGN.md`.

## Expected Component Qualities

- **Accessible:** keyboard navigation, semantic markup, labels, and focus states.
- **Responsive:** works on desktop, tablet, and mobile.
- **Composable:** supports composition over large prop surfaces.
- **Consistent:** aligned with the light-theme palette and visual direction.
