"""Runpod queue handler for the layer 20 activation verbalizer only."""

import re
from pathlib import Path

import torch
import yaml
from huggingface_hub import snapshot_download
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = "kitft/nla-qwen2.5-7b-L20-av"
REVISION = "b88469162777ae6553bc14208eb0cb579336f8f4"
DIMENSIONS = 3584


def checkpoint():
    cache = Path("/runpod-volume/huggingface-cache/hub")
    local = cache / ("models--" + MODEL.replace("/", "--")) / "snapshots" / REVISION
    if local.is_dir():
        return local
    return Path(snapshot_download(MODEL, revision=REVISION))


def prompt(path, tokenizer):
    meta = yaml.safe_load((path / "nla_meta.yaml").read_text())
    tokens = meta["tokens"]
    content = meta["prompt_templates"]["av"].format(injection_char=tokens["injection_char"])
    ids = tokenizer.apply_chat_template(
        [{"role": "user", "content": content}], tokenize=True, add_generation_prompt=True
    )
    marker = tokens["injection_token_id"]
    if ids.count(marker) != 1:
        raise ValueError("Expected a single activation marker")
    index = ids.index(marker)
    if (ids[index - 1] != tokens["injection_left_neighbor_id"]
            or ids[index + 1] != tokens["injection_right_neighbor_id"]):
        raise ValueError("Unexpected activation marker context")
    return ids, index, meta["extraction"]["injection_scale"]


def make_handler(path):
    tokenizer = AutoTokenizer.from_pretrained(path)
    ids, index, scale = prompt(path, tokenizer)
    model = AutoModelForCausalLM.from_pretrained(
        path, dtype=torch.bfloat16, device_map="cuda:0", use_safetensors=True
    ).eval()
    with torch.no_grad():
        template = model.get_input_embeddings()(torch.tensor([ids], device=model.device))

    @torch.inference_mode()
    def handle(job):
        values = job["input"]["activations"]
        if not isinstance(values, list) or len(values) != DIMENSIONS:
            raise ValueError("Expected 3584 activation values")
        vector = torch.tensor(values, dtype=torch.float32, device=model.device)
        if vector.shape != (DIMENSIONS,) or not torch.isfinite(vector).all():
            raise ValueError("Invalid activation vector")

        # The AV was trained with a fixed injection norm. Only rescale here,
        # after converting the unnormalized percentile coordinates to floats.
        embeddings = template.clone()
        embeddings[0, index] = vector / (vector.norm().clamp_min(1e-8) / scale)
        output = model.generate(
            inputs_embeds=embeddings, attention_mask=torch.ones_like(embeddings[:, :, 0], dtype=torch.long),
            do_sample=True, temperature=1.0, top_k=0, max_new_tokens=256,
            pad_token_id=tokenizer.eos_token_id,
        )
        text = tokenizer.decode(output[0], skip_special_tokens=True)
        match = re.search(r"<explanation>(.*?)</explanation>", text, re.DOTALL)
        if not match or not match[1].strip():
            raise ValueError("Incomplete verbalizer output")
        return {"explanation": match[1].strip()}

    return handle


if __name__ == "__main__":
    import runpod

    runpod.serverless.start({"handler": make_handler(checkpoint())})
