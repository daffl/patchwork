---
"@inkandswitch/patchwork-filesystem": patch
"@inkandswitch/patchwork-bootloader": patch
---

Discover Automerge package plugin descriptions in a worker, load lazily on the main thread.

When the `ModuleWatcher` loads an Automerge folder-doc package (from a module-settings `modules` list or a doc's `suggestedImportUrl`), the package entry point now runs in a dedicated `package-description-worker` purely to read its exported plugin descriptions. Those descriptors are sent to the main thread and registered; each plugin's `load()` re-imports the package at the same heads on the main thread and calls the real loader (`importPluginFromFolderDocUrl`). `ModuleWatcher` gains an optional `importAutomergeModule` hook (defaulting to the previous direct import) so non-browser callers are unaffected.
