Instructions for Healthspan Database Manager

## The project this code serves creates a secure, robust web app to track and analyze my purchase, use, and reflections of various healthspan-promoting medicines and supplements. This document outlines the project's purpose, architecture, and development guidelines. It is intended for developers contributing to the project.

## Project Overview
- **Healthspan Database Manager** is a React + Vite web app for managing supplement inventory and history, using Firebase for authentication and data storage.
- Main UI logic is in [src/App.jsx](src/App.jsx), entry point is [src/main.jsx](src/main.jsx), and the app is mounted in [index.html](index.html).
- Tailwind CSS is used for styling, configured via [tailwind.config.js](tailwind.config.js) and [postcss.config.js](postcss.config.js).

## Architecture & Data Flow
- **Firebase** is initialized in [src/App.jsx](src/App.jsx). All Firestore and Auth logic is handled directly in this file.
- User authentication is required; login form is shown if not authenticated.
- Supplement data is stored per user in Firestore under `users/{uid}/supplements`.
- Each supplement can have a history log in `users/{uid}/supplements/{supplementId}/logs`.
- UI state (tabs, filters, editing, history) is managed via React hooks.

## Developer Workflows
- **Local development:**
  - Start dev server: `npm run dev` (uses Vite)
  - Build for production: `npm run build`
  - Preview production build: `npm run preview`
- **Firebase setup:**
  - You must paste your Firebase config in [src/App.jsx](src/App.jsx) for the app to work.
- **Styling:**
  - Tailwind classes are used throughout. Update [tailwind.config.js](tailwind.config.js) if adding new files/components.

## Project-Specific Patterns
- All business logic (CRUD, history, filtering) is in [src/App.jsx](src/App.jsx).
- Supplement IDs are generated via `Date.now()` (not UUIDs).
- History logs are written for dosage/status changes and restocks.
- No routing: single-page app, all views are conditional renders in [src/App.jsx](src/App.jsx).
- Icons are from `lucide-react`.

## Integration Points
- **Firebase:** Only Firestore and Auth are used; no Storage or Functions.
- **External dependencies:** See [package.json](package.json) for versions.

## Conventions
- Use React functional components and hooks.
- Keep all supplement-related logic in [src/App.jsx](src/App.jsx).
- Use Tailwind for all styling.
- No tests or custom build steps are present.

## Examples
- To add a new supplement, use the `handleAddNew` function in [src/App.jsx](src/App.jsx).
- To log a purchase/restock, use `handleRestock`.
- To edit a supplement, use `handleSaveEdit`.

---