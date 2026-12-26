# The natural language continuum

[Explore the continuum](https://bnitzlab.github.io/natural-language-continuum/). Click either concept to choose from 100 entries. The slider starts at the selected end. Move it to interpolate between two concepts, then scroll or drag the vector to browse its 3,584 dimensions.

## Data

The site uses the 100 Qwen layer 20 activations from [Interconcept Space](https://enricobottazzi.github.io/inter-concept-space/).

- `vectors.bin` contains 100 rows of 3,584 little-endian float32 values. They come from the `activation` column in the [original dataset](https://huggingface.co/datasets/syvb/nla-recon-loss-sweep/tree/47cc32541a3a6eaac63c48916bb8f61a38e5dd68/data), in [selection order](https://github.com/enricobottazzi/inter-concept-space/blob/main/data/selection/qwen_layer20_seed42_n100.json).
- `concepts.json` has one label and decoded sentence per row. The labels describe the model’s interpretations. Some outputs are fragments.
- `pairs/{low}.json` maps each higher endpoint ID to its 99 precomputed intermediate sentences. The 4,950 pairs use [Interconcept Space’s sentence extraction](https://github.com/enricobottazzi/inter-concept-space/blob/main/explanations.js), falling back to the model’s context when the sentence is blank.
- `bounds.bin` stores per-dimension 1st and 99th percentiles as two little-endian float32 arrays, computed by `scripts/bounds.py` from [FineFineWeb](https://huggingface.co/datasets/Yooniel/qwen2.5-7b-instruct-nla-L20-finefineweb-100k/blob/811f4afffe7fc32e7bd217f0174462f7c07ff03a/av_sft_shuf.full.parquet).

The browser interpolates raw values in ascending endpoint order with float32 weights, products and sum. Reversing the endpoints reverses the step. Only the displayed positions are clipped to their percentile bounds.

## Publishing

GitHub Pages serves `interface/` on pushes to `main`. All data is static and same-origin. Run `node --test tests/*.test.mjs` to check the dataset and `python3 -m http.server --directory interface` to preview it.
