---
"@inkandswitch/patchwork-filesystem": patch
"@inkandswitch/patchwork-plugins": patch
---

Record `createdWith` on new documents.

`createDocOfDatatype2` now writes a `@patchwork.createdWith` URL pinned to the package's heads alongside the heads-free `suggestedImportUrl`. `suggestedImportUrl` still loads the latest tool when a document is reopened; `createdWith` preserves the exact tool version the document was created with. Added `getCreatedWith(doc)` and the `createdWith` field on `HasPatchworkMetadata`.
