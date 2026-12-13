# Bhai Hisab

**Bhai Hisab** is a mobile-friendly, offline-capable shared expense tracker built for roommates, friends, and small groups. It helps track who paid, split bills, calculate balances, settle dues, and manage personal spending budgets.

The app runs entirely in the browser. It does not require a backend server or account, and its data is stored locally using IndexedDB.

## Use the Live App

You can use Bhai Hisab directly in your browser without cloning the repository or installing anything:

**[Open Bhai Hisab](https://shared-expense-hoc0reh0p-bi-xu.vercel.app/)**

On your first visit, set up your profile and add the people you share expenses with. You can optionally install it from your browser as a Progressive Web App (PWA).

Your information stays in the browser and device where you enter it. There is no account or cloud sync, so use **Settings → Export Backup** to keep a copy or move your data to another browser/device.

The source-code instructions below are optional. They are for developers who want to work on the project or people who want to run their own deployment.

## Features

### Shared Expenses

- Add and edit expenses
- Assign a payer and multiple beneficiaries
- Split bills equally or with custom shares
- Add itemized line items for custom splits
- Use quick-access favorite items to build a bill
- Evaluate simple math expressions in the amount field
- Categorize expenses as food, drinks, groceries, travel, room, entertainment, or other
- Track expense history and split groups
- Share or copy settlement details

### Balance and Settlement

- View total balances, money to pay, and money to receive
- See balances for each roommate
- Record settlements and clear balances
- Open a roommate's detailed transaction history
- Generate a WhatsApp reminder with the pending amount
- Include a UPI ID in reminders when configured

### PocketGuard Budgets

- Create a personal budget for a date range
- Add top-ups to an existing budget
- Reserve money for planned expenses
- Mark reserved expenses as paid or unpaid
- Log categorized spending
- Monitor daily spending guidelines and budget pace
- View `ON TRACK`, `CAUTION`, or `CRITICAL` status
- Project savings or a potential deficit

### Data and Privacy

- Browser-based IndexedDB storage through Dexie
- User profile and UPI ID
- JSON backup export and import
- Clear all stored app data
- Optional sample data for trying the app
- No server-side account or database

### PWA Support

- Installable as a standalone app
- Mobile and desktop layouts
- Automatic service-worker updates
- App icons and manifest support

## Tech Stack

| Area                    | Technology                |
| ----------------------- | ------------------------- |
| UI                      | React 19                  |
| Language                | TypeScript 5              |
| Build tool              | Vite 6                    |
| Local database          | Dexie / IndexedDB         |
| Reactive database hooks | dexie-react-hooks         |
| Icons                   | Lucide React              |
| QR codes                | qrcode.react              |
| PWA                     | vite-plugin-pwa / Workbox |
| Testing runner          | Vitest                    |

## Run from Source (Optional)

### Requirements

- [Node.js](https://nodejs.org/) 18 or newer
- npm, included with Node.js
- A current browser with IndexedDB support (Chrome, Edge, Firefox, or Safari)
- Internet access only for installation and package downloads; the built app can operate locally in the browser

> PWA installation works best when the app is served through HTTPS or from `localhost`.

### Installation

1. Clone the repository:

```powershell
git clone https://github.com/bisuuu4/SharedExpense.git
cd SharedExpense
```

2. Install dependencies:

```powershell
npm install
```

To reproduce the dependency versions recorded in `package-lock.json`:

```powershell
npm ci
```

3. Start the development server:

```powershell
npm run dev
```

Open the URL printed by Vite, usually:

```text
http://localhost:5173/
```

### Available Commands

| Command           | Description                                                      |
| ----------------- | ---------------------------------------------------------------- |
| `npm run dev`     | Start the Vite development server                                |
| `npm run build`   | Run TypeScript checking and create a production build in `dist/` |
| `npm run preview` | Preview the production build locally                             |
| `npm test`        | Run the Vitest test runner once                                  |

No test files are currently included. `npm test` is available for future tests and test suites.

### Build and Self-Host

Build the application:

```powershell
npm run build
```

Preview it locally:

```powershell
npm run preview
```

Deploy the contents of the generated `dist/` directory to any static web host, such as:

- GitHub Pages
- Netlify
- Vercel
- Cloudflare Pages
- A local static web server

For deployment below a subdirectory rather than at the domain root, configure Vite's `base` option in `vite.config.ts` and use matching hosting routes.

## Using the App

1. Open the app and allow it to initialize its local database.
2. Add roommates from the **People** screen.
3. Set your display name and UPI ID in **Settings**.
4. Use **Add Expense** to record a payment and choose the people who share it.
5. Choose equal or custom splitting, or use itemized/custom shares.
6. Open **Home** or **People** to view balances.
7. Use the settlement option to record a payment or clear a balance.
8. Use **PocketGuard** to create and track a personal budget.
9. Export a JSON backup regularly from **Settings**.

On the first run, the app creates the default `ME` profile and may load sample people and transactions so the interface is immediately usable. Sample data can also be loaded again from Settings for testing.

## Data Storage

All application data is stored in the browser's IndexedDB database named `CozyLedgerDB`.

This means:

- Data is specific to the browser and browser profile
- Clearing browser/site data will remove the app's records
- Private/incognito sessions may discard data when the session closes
- Switching browser, device, or domain requires importing a backup
- There is no automatic cloud synchronization

Back up important data by opening **Settings** and choosing **Export Backup**. To restore it on a browser or device, choose **Import Backup** and select the exported JSON file.

## Project Structure

```text
src/
├── App.tsx                 # Main tab and modal routing
├── main.tsx                # React entry point
├── components/
│   ├── common/             # Shared UI components
│   ├── expense/            # Add/edit expense interface
│   ├── history/            # Transaction history and digital bill
│   ├── home/               # Home dashboard
│   ├── layout/             # Desktop/mobile app navigation
│   ├── people/             # People and person details
│   ├── pocketguard/        # Budget UI and budget modals
│   ├── settlement/         # Settlement interface
│   └── settings/           # Profile, backup, favorite items
├── config/
│   └── appConfig.ts        # Application name, version, tagline
├── db/
│   ├── database.ts         # Dexie database and schema
│   ├── repositories.ts     # Expense and people operations
│   ├── budgetRepository.ts # PocketGuard operations
│   └── seed.ts             # Initial and sample data
├── domain/
│   ├── balanceEngine.ts    # Balance calculation
│   ├── currencyUtils.ts    # INR and paise conversion
│   ├── pocketGuardEngine.ts# Budget calculations
│   ├── splitEngine.ts      # Equal/custom split calculations
│   └── whatsappUtils.ts    # WhatsApp reminder links
├── types/
│   └── index.ts            # Shared TypeScript interfaces
├── utils/
│   └── mathParser.ts       # Amount math expression parser
└── styles/
    ├── global.css          # Global styles
    └── variables.css       # Shared CSS variables
```

## Configuration

Application branding is defined in [`src/config/appConfig.ts`](src/config/appConfig.ts). PWA name, icons, theme color, display mode, and offline behavior are defined in [`vite.config.ts`](vite.config.ts).

The app currently uses no environment variables or external API keys.

## Troubleshooting

### `npm run dev` fails

- Confirm Node.js is installed: `node --version`
- Confirm npm is installed: `npm --version`
- Remove stale dependencies and reinstall:

  ```powershell
  Remove-Item -Recurse -Force node_modules
  npm ci
  ```

### The page is blank

- Open browser developer tools and check the Console tab
- Verify that JavaScript is enabled
- Confirm that IndexedDB is allowed for the site
- Try a local or private-window browser session to distinguish browser storage state

### The app does not appear offline

- Access it through `localhost` or HTTPS
- Complete the first visit so the service worker can cache the production build
- Rebuild and redeploy after source changes

### Data is missing after moving devices or browsers

The data is not synchronized automatically. Export a JSON backup from the old browser and import it in the new one through **Settings**.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Keep changes focused and compatible with the existing TypeScript and React patterns
4. Run `npm run build` before submitting
5. Open a pull request with a clear summary and testing notes

## License

No license file is currently included. If you plan to distribute or reuse this project, add or confirm an appropriate license with the repository owner.
