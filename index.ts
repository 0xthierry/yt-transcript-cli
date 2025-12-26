#!/usr/bin/env bun
import { fetchTranscript } from "@egoist/youtube-transcript-plus";

interface TranscriptSegment {
  text: string;
  duration: number;
  offset: number;
}

interface VideoMetadata {
  title: string;
  url: string;
}

// Extract video ID from YouTube URL
function extractVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([^&\n]+)/,
    /(?:youtu\.be\/)([^?\n]+)/,
    /(?:youtube\.com\/embed\/)([^?\n]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

// Generate URL-friendly slug from title
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Fetch video metadata using YouTube oEmbed API
async function fetchVideoMetadata(videoId: string, originalUrl: string): Promise<VideoMetadata> {
  const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;

  const response = await fetch(oembedUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch video metadata: ${response.status}`);
  }

  const data = (await response.json()) as { title?: string };
  return {
    title: data.title || "Untitled Video",
    url: originalUrl,
  };
}

// Decode HTML entities in text
function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// Format transcript segments into readable text
function formatTranscript(segments: TranscriptSegment[]): string {
  return segments
    .map((segment) => {
      const minutes = Math.floor(segment.offset / 60);
      const seconds = Math.floor(segment.offset % 60);
      const timestamp = `[${minutes}:${seconds.toString().padStart(2, "0")}]`;
      return `${timestamp} ${decodeHtmlEntities(segment.text)}`;
    })
    .join("\n\n");
}

// Create markdown content with YAML frontmatter
function createMarkdownContent(
  metadata: VideoMetadata,
  transcript: string
): string {
  const escapedTitle = metadata.title.replace(/"/g, '\\"');

  return `---
title: "${escapedTitle}"
url: "${metadata.url}"
---

${transcript}
`;
}

// Get unique output path, appending number suffix if file exists
async function getUniqueOutputPath(outputDir: string, baseSlug: string): Promise<string> {
  let outputPath = `${outputDir}/${baseSlug}.md`;
  let counter = 1;

  while (await Bun.file(outputPath).exists()) {
    outputPath = `${outputDir}/${baseSlug}-${counter}.md`;
    counter++;
  }

  return outputPath;
}

// Process a single video URL
async function processVideo(url: string, outputDir: string): Promise<void> {
  const trimmedUrl = url.trim();
  const videoId = extractVideoId(trimmedUrl);

  if (!videoId) {
    console.error(`Invalid YouTube URL: ${url}`);
    return;
  }

  console.log(`Processing: ${trimmedUrl}`);

  try {
    const metadata = await fetchVideoMetadata(videoId, trimmedUrl);
    const slug = slugify(metadata.title);
    const outputPath = await getUniqueOutputPath(outputDir, slug);

    let transcript: string;
    try {
      const result = await fetchTranscript(videoId);
      transcript = formatTranscript(result.segments);
    } catch (error) {
      // No transcript available - create file with note
      transcript = "_No transcript available for this video._";
      console.warn(`  Warning: No transcript available for ${metadata.title}`);
    }

    const content = createMarkdownContent(metadata, transcript);
    await Bun.write(outputPath, content);
    console.log(`  Saved: ${outputPath}`);
  } catch (error) {
    console.error(`  Error processing ${url}:`, error);
  }
}

// Read input from stdin
async function readStdin(): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of Bun.stdin.stream()) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf-8");
}

// Check if stdin has data (is being piped)
function hasStdinData(): boolean {
  return !process.stdin.isTTY;
}

// Parse CLI arguments
function parseArgs(args: string[]): { urls: string[]; outputDir: string | null } {
  const urls: string[] = [];
  let outputDir: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--output-dir" || arg === "-o") {
      outputDir = args[++i] ?? null;
    } else if (!arg?.startsWith("-")) {
      urls.push(arg);
    }
  }

  return { urls, outputDir };
}

// Main function
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const parsed = parseArgs(args);
  let content: string;

  if (parsed.urls.length > 0) {
    // Use arguments as URLs (joined by newlines)
    content = parsed.urls.join("\n");
  } else if (hasStdinData()) {
    // Read from stdin (piped input)
    content = await readStdin();
  } else {
    console.error("Usage:");
    console.error("  yt-transcript <url1> [url2] ... [--output-dir <path>]");
    console.error("  echo 'url' | yt-transcript [--output-dir <path>]");
    console.error("");
    console.error("Options:");
    console.error("  --output-dir, -o  Output directory for transcripts");
    process.exit(1);
  }

  const urls = content
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  if (urls.length === 0) {
    console.error("No URLs found in input.");
    process.exit(1);
  }

  console.log(`Found ${urls.length} URL(s) to process.\n`);

  let outputDir: string;

  if (parsed.outputDir) {
    // CLI mode: use provided output directory
    outputDir = parsed.outputDir;
    await Bun.write(`${outputDir}/.gitkeep`, "");
    console.log(`Output directory: ${outputDir}\n`);
  } else {
    // Script mode: use hardcoded transcript/ with request ID
    const requestId = Math.random().toString(36).substring(2, 7);
    outputDir = `transcript/${requestId}`;
    await Bun.write(`${outputDir}/.gitkeep`, "");
    console.log(`Request ID: ${requestId}\n`);
  }

  // Process each URL sequentially
  for (const url of urls) {
    await processVideo(url, outputDir);
  }

  // Output absolute path to results folder
  const absolutePath = await Bun.file(outputDir).name;
  const cwd = process.cwd();
  console.log(`\n${cwd}/${outputDir}`);
}

main();
