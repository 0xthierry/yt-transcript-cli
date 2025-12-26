# yt-transcript

A CLI tool to fetch YouTube video transcripts and save them as markdown files.

## Install

```bash
bun install
```

## Usage

### Pass URLs as arguments

```bash
bun run index.ts "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
bun run index.ts "https://www.youtube.com/watch?v=dQw4w9WgXcQ" "https://youtu.be/jNQXAC9IVRw"
```

### Pipe URLs via stdin

```bash
echo "https://www.youtube.com/watch?v=dQw4w9WgXcQ" | bun run index.ts
cat urls.txt | bun run index.ts
```

### Custom output directory

```bash
yt-transcript "https://www.youtube.com/watch?v=dQw4w9WgXcQ" --output-dir ./my-transcripts
yt-transcript "https://www.youtube.com/watch?v=dQw4w9WgXcQ" -o /path/to/output
```

### Output

Transcripts are saved to `transcript/<request-id>/` and the absolute path is printed when complete:

```
Found 2 URL(s) to process.

Request ID: s8a19

Processing: https://www.youtube.com/watch?v=dQw4w9WgXcQ
  Saved: transcript/s8a19/never-gonna-give-you-up.md
Processing: https://youtu.be/jNQXAC9IVRw
  Saved: transcript/s8a19/me-at-the-zoo.md

/home/user/yt-transcript/transcript/s8a19
```

Each run generates a unique request ID to group transcripts together.

## Output Format

Each transcript is saved as markdown with YAML frontmatter:

```markdown
---
title: "Video Title"
url: "https://www.youtube.com/watch?v=..."
---

[0:00] First line of transcript

[0:05] Second line of transcript
```
