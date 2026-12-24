# Interconcept Space

Explore Qwen2.5-7B-Instruct’s layer 20 activation space two dimensions at a time. Each point on the grid represents a full activation vector. The [activation verbalizer](https://huggingface.co/kitft/nla-qwen2.5-7b-L20-av) describes the selected vector in natural language.

## The grid

Each of the 3,584 dimensions has **32 positions**, numbered 0–31. The 31 equal steps span that dimension’s 1st to 99th percentile, inclusive. Each plane contains 1,024 points. Use the same bounds for everyone.

For dimension `d` and position `i`, the activation value is

```text
value(d, i) = p01[d] + (i / 31) × (p99[d] − p01[d])
```

Store a point as its 3,584 integer positions. Use these for exact comparisons and convert them to activation values for inference.

## Reference dataset and grid bounds

Use only [`av_sft_shuf.full.parquet`](https://huggingface.co/datasets/Yooniel/qwen2.5-7b-instruct-nla-L20-finefineweb-100k/blob/811f4afffe7fc32e7bd217f0174462f7c07ff03a/av_sft_shuf.full.parquet) (1.57 GB) from [Yooniel’s FineFineWeb dataset](https://huggingface.co/datasets/Yooniel/qwen2.5-7b-instruct-nla-L20-finefineweb-100k). Each row contains the raw output of Qwen2.5-7B-Instruct block 20 (`hidden_states[21]`) at the final token of a sampled text prefix.

1. Read the `activation_vector` column for all 247,255 rows. Keep the vectors unnormalized.
2. Compute the 1st and 99th percentiles independently for each of the 3,584 dimensions.
3. Save `p01` and `p99` in dimension order as two float32 arrays in one static file (28 KiB total).

Run this once on CPU. The demo uses only the saved bounds at runtime. Keep them fixed so cached coordinates retain their meaning across visits.

## On page load

1. Independently sample a position from 0–31 for each of the 3,584 dimensions, with all positions equally likely.
2. Pick two distinct dimensions at random for X and Y. Show the **32 × 32 grid** with the cursor at the starting point.
3. Immediately request the starting point’s explanation. This starts the GPU if needed. Show a few precomputed examples while it loads, separate from the current point’s explanation.

## Interface

Use the [original Every Icon page](https://archive.rhizome.org/artbase/1722/eicon.html) as the visual reference. Keep the background white, the text black and the type in the browser’s default serif. Use a 225-pixel square with 32 rows and 32 columns. Each cell has a 6 × 6 pixel interior and shares a 1-pixel black border with its neighbours. Leave unexplored cells white, fill explored cells black and outline the current selection.

The only axis controls are two compact dropdowns. Put the horizontal dimension below the grid and the vertical dimension to its left. Both use the format `x721`, `x1284`, etc. Omit projection lines, ticks and coordinate readouts.

## Exploration

- Move the cursor with the mouse, arrow keys or touch. Each arrow press moves one grid position. Moving on the grid changes only X and Y. The other 3,582 coordinates stay fixed.
- Click, tap or press Enter to confirm a point. After the initial request, movement alone never triggers generation.
- Show the explanation beside the grid on desktop and below it on mobile. Keep it associated with the point that produced it, even if the cursor moves while the request is pending.
- Let users change either axis to any other dimension, keeping X and Y distinct. Preserve all 3,584 positions, place the cursor at the new X and Y coordinates and refresh the visible markers. Changing axes never triggers generation.

## Shared history

**Generate once per full vector, globally.** Every visitor shares the same persistent cache. The complete set of 3,584 positions identifies a point regardless of which axes are visible.

- Mark an explored point only when all 3,582 coordinates outside the current axes match exactly. Never project points from other planes. A fresh plane may have no previous markers.
- Selecting a saved point returns its original explanation immediately, without calling the GPU.
- For a new point, send only the 3,584 activation values to the verbalizer. Use stochastic generation and save the first successful explanation. Concurrent requests for the same point share one generation. A failed request can be retried.

For example, explore dimensions 1 and 2 with dimension 3 fixed at position 10. Switch an axis to dimension 3, move to position 25, then switch back. The original markers disappear. Restoring dimension 3 to position 10 brings them back if the other fixed coordinates are unchanged.

## Hosting

Run only the [15.2 GB verbalizer](https://huggingface.co/kitft/nla-qwen2.5-7b-L20-av/tree/main) on Runpod Serverless. Use an RTX A5000 (24 GB), zero minimum workers, one maximum worker and a 60-second idle timeout.

Allow roughly 30 seconds for a cold start and [3–4 seconds for a 150-token explanation](https://www.runpod.io/articles/guides/best-gpu-for-llm-inference) once loaded. At [\$0.75 per GPU hour](https://www.runpod.io/pricing), 100 visits averaging 1.5–4 billed minutes each would cost about **\$2–5 per month** in compute. These are planning estimates.

## Future idea

Let visitors colour an explored pixel using the [original 16-colour r/place palette](https://lospec.com/palette-list/r-place). Remember its colour alongside its explanation. Keep the first version monochrome.
