# Contributing to DOSS

Thank you for contributing to **DOSS (Distributed Object Storage System)**.

## Development Workflow
1. Create a feature branch from `main` (`feat/issue-NNN-short-description`).
2. Keep backend and frontend code in pure JavaScript (Node.js ESM `.js` and React `.jsx`).
3. Run tests and builds before opening a Pull Request:
   - Backend: `cd backend && npm test`
   - Frontend: `cd frontend && npm run build`
4. Reference the corresponding issue (`Closes #N`) in your PR description.
5. All Pull Requests are merged via **Squash and Merge**.
