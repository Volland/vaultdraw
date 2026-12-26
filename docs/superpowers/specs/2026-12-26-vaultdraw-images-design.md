# Vaultdraw images design

Pictures can be pasted, dropped or inserted into a drawing, stored the way the Obsidian Excalidraw plugin stores them.

## Goals
Put a screenshot on the board. Keep the drawing file small and readable by Obsidian.

## Non-goals
Cropping to a new file, image compression, deleting image files that no drawing uses, PDF and formula embeds.

## Approaches
- **Vault file and embed.** Write the picture to a file and add `fileId: [[name]]` under `## Embedded Files`. Picked.
- **Data inside the drawing JSON.** No extra files, but Obsidian expects attachments and the file grows with every picture.

## How
- The canvas's image menu only works inside Obsidian, so it is hidden and **Insert picture…** uses a file chooser.
- The canvas sends the data of a new picture with the patch that adds its element; the file is written before the drawing changes.
- Folder: `attachmentFolderPath` from the nearest `.obsidian/app.json`, else the drawing's folder.
- Name: `Pasted Image <date time> <8 characters of the file id>.<ext>`. An existing file is never overwritten.
- Types: PNG, JPEG, GIF, SVG, WebP. Anything else is refused with a message.
- Undo removes the element and the embed line. The picture file stays, as it does in Obsidian.
- Mermaid diagram types that convert to a picture are now inserted and saved the same way.

## Not verified
Obsidian has not opened a picture added here.
