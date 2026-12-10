# Playground — single draft PR
- M01: app routes, navigation, bilingual registry, metadata.
- M02: gallery, motion, filtering, responsive layout.
- M03: shared runtime, controls, presets, fullscreen.
- M04: Form & Formula and Type in Motion.
- M05: Fluid Dynamics and Particle Theory.
- M06: Sound Sculpture and Gravity Room.
- M07: Material Lab and Neural Lab.
- M08: exports, performance, mobile, accessibility, regression.

Keep all milestones on feat/interactive-playground in one draft PR. Verify each before moving to the next. Do not merge or deploy. Planned entries are not working experiments and must not be labeled ready until their real implementation is integrated. No database, login or server-side uploads are required.

## M02 implementation
- Editorial gallery with deterministic SVG concept art, bilingual filters, visible counts, and keyboard-accessible concept links. Planned entries remain explicitly unavailable for play.
- Responsive one/two/three-column layout, theme tokens, reduced-motion CSS, no WebGL or new runtime dependencies.
- Tailwind now scans features/ to include M01 and future Playground utilities.
- Test: npm run test:playground; npm run build. Manual browser checks: EN/TH, light/dark, widths 320/768/1440, all seven filters, concept navigation/back, keyboard focus, reduced motion, no horizontal overflow. Record actual results before marking release-ready.
