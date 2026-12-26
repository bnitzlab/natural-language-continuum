# The natural language continuum

Explore Qwen2.5-7B-Instruct’s layer 20 activation space by adjusting one slider per dimension. The prototype in `interface/` uses sample explanations cached in the browser. The planned [activation verbalizer](https://huggingface.co/kitft/nla-qwen2.5-7b-L20-av) will describe the full vector in natural language.

## Slider levels

Each of the 3,584 dimensions has **32 positions**, numbered 0–31. The 31 equal steps span that dimension’s 1st to 99th percentile, inclusive. Use the same bounds for everyone.

For dimension `d` and position `i`, the activation value is

```text
value(d, i) = p01[d] + (i / 31) × (p99[d] − p01[d])
```

Store a point as its 3,584 integer positions. Use these for exact comparisons and convert them to activation values for inference.

## Reference dataset and slider bounds

Use only [`av_sft_shuf.full.parquet`](https://huggingface.co/datasets/Yooniel/qwen2.5-7b-instruct-nla-L20-finefineweb-100k/blob/811f4afffe7fc32e7bd217f0174462f7c07ff03a/av_sft_shuf.full.parquet) (1.57 GB) from [Yooniel’s FineFineWeb dataset](https://huggingface.co/datasets/Yooniel/qwen2.5-7b-instruct-nla-L20-finefineweb-100k). Each row contains the raw output of Qwen2.5-7B-Instruct block 20 (`hidden_states[21]`) at the final token of a sampled text prefix.

1. Read the `activation_vector` column for all 247,255 rows. Keep the vectors unnormalized.
2. Compute the 1st and 99th percentiles independently for each of the 3,584 dimensions.
3. Save `p01` and `p99` in dimension order as two float32 arrays in one static file (28 KiB total).

Run this once on CPU. The demo uses only the saved bounds at runtime. Keep them fixed so cached coordinates retain their meaning across visits.

## Interface

- The unlinked BNITZ rosette sits above Random, Import and Export. Random replaces the vector while keeping the selected dimension. Import and Export are disabled placeholders.
- Start on dimension 1 with a random vector. Scroll, drag vertically, use the vertical slider or press ↑ and ↓ to select a dimension. The selected row stays centered and its index appears beside the slider handle for 1.2 seconds after movement stops. Click or tap the handle to show the index again.
- To jump to a dimension, tap the magnifying glass below the left slider, enter a number (1–3584) and press Enter or tap the icon again.
- Only the + and − buttons or keys change the selected level, one step at a time.
- Mark each pending edit with a pale blue row and a darker blue tick on the left navigation track. Show ✓ and × to the right of the sliders while editing. Click ✓ or press V to confirm the whole vector and show its explanation in the same space. Click × or press X to restore the last confirmed vector and its explanation.

## Planned shared history

**Generate once per full vector, globally.** Every visitor shares the same persistent cache. The complete set of 3,584 positions identifies a point.

- Selecting a saved point returns its original explanation immediately, without calling the GPU.
- For a new point, send only the 3,584 activation values to the verbalizer. Use stochastic generation and save the first successful explanation. Concurrent requests for the same point share one generation. A failed request can be retried.

## Hosting

Run only the [15.2 GB verbalizer](https://huggingface.co/kitft/nla-qwen2.5-7b-L20-av/tree/main) on Runpod Serverless. Use an RTX A5000 (24 GB), zero minimum workers, one maximum worker and a 60-second idle timeout.

Allow roughly 30 seconds for a cold start and [3–4 seconds for a 150-token explanation](https://www.runpod.io/articles/guides/best-gpu-for-llm-inference) once loaded. At [\$0.75 per GPU hour](https://www.runpod.io/pricing), 100 visits averaging 1.5–4 billed minutes each would cost about **\$2–5 per month** in compute. These are planning estimates.
