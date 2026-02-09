# Healthspan Database Manager - Agent Context

## Project Purpose
This project creates a secure, robust web app to track and analyze the purchase, use, and reflections of various healthspan-promoting medicines and supplements. It allows the user to manage inventory, track complex dosages, log history, and export data.

## Tech Stack
- **Framework:** React + Vite
- **Styling:** Tailwind CSS
- **Backend:** Firebase (Firestore & Auth)
- **Icons:** Lucide React

## Current State & Recent Changes (Continuity)
- **Mobile Responsiveness:** The app is mobile-friendly. The sidebar is collapsible on mobile (controlled by `mobileMenuOpen` state) and a hamburger menu is available in the header.
- **Data Structure Update:**
    -   Migrated from simple `vendor` string to `productName` and `productLink`.
    -   Migrated from single `timeOfDay` string to `timesOfDay` array for multi-dose support.
    -   Added `dosePerDay` which is formulaicly calculated based on `dosage` * `timesOfDay.length`.
- **CSV Export:** A specific export function exists that formats columns in this exact order: Name, Alt Names, Function, Interactions, Evidence, Status, Dose, Time(s) of Dose, Dose/Day, Product Name, Product Link.

## Architecture & Data Flow
- **Main Logic:** All core logic resides in `src/App.jsx`.
- **Auth:** Firebase Auth handles user sessions.
- **Database:** Firestore stores data under `users/{uid}/supplements`.
    -   Sub-collection: `logs` for history tracking (dosage changes, status changes, restocks).
- **State:** Managed via React hooks (`useState`, `useEffect`) in `App.jsx`.

## Key Components & Patterns
- **`TIME_OPTIONS`:** Constant array defining valid dosage times (e.g., "Pre-Breakfast", "With Dinner").
- **`handleExportCSV`:** Generates the CSV download.
- **`handleSaveEdit`:** Handles updates and writes audit logs to the sub-collection.
- **Legacy Support:** The UI handles legacy data (e.g., old `vendor` field) gracefully during display and migration during edits.

## Developer Workflows
- **Run:** `npm run dev`
- **Build:** `npm run build`
- **Config:** Firebase config is pasted directly in `src/App.jsx`.

## Conventions
- Use Tailwind for all styling.
----
- Keep components functional and hooks-based.
- Lucide icons are used for UI elements.