# The natural language continuum

[Explore Qwen2.5-7B-Instruct’s layer 20 activation space](https://bnitzlab.github.io/natural-language-continuum/) by adjusting one slider per dimension. Select ✓ or press V to ask the [activation verbalizer](https://huggingface.co/kitft/nla-qwen2.5-7b-L20-av) to describe the full vector. Export and import the 3,584 integer positions as a JSON array to revisit a point.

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

## Shared history

**Generate once per full vector, globally.** Every visitor shares the same persistent cache. The complete set of 3,584 positions identifies a point.

- Selecting a saved point returns its original explanation immediately, without calling the GPU.
- For a new point, send only the 3,584 activation values to the verbalizer. Use stochastic generation and save the first successful explanation. Concurrent requests for the same point share one generation. A failed request can be retried.

## Hosting

GitHub Pages publishes `interface/` on pushes to `main`. The Cloudflare Worker in `api/` uses one Durable Object per point. It converts slider positions to raw activation values using `interface/bounds.bin`. Only the verbalizer rescales the vector for embedding injection, as specified by the checkpoint. The API limits new generations to 12 per minute per IP at each Cloudflare location. Cached reads are unrestricted.

Run only the [15.2 GB verbalizer](https://huggingface.co/kitft/nla-qwen2.5-7b-L20-av/tree/main) on Runpod Serverless. Use an RTX A5000 (24 GB), zero minimum workers, one maximum worker and a 60-second idle timeout.

The first deployment test took 103 seconds in the queue and 4.9 seconds to generate the explanation. At [\$0.75 per GPU hour](https://www.runpod.io/pricing), 100 visits averaging 1.5–4 billed minutes each would cost about **\$2–5 per month** in compute. This is a planning estimate.
