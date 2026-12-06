"""
ZeroGPU Gradio Space: Stage-1 CellGemma respond for Ray (P4-3).

Loads google/cellgemma-e4b once at module level (ZeroGPU expects CUDA placement
outside @spaces.GPU). Returns ranked residual DEGs (+GENE / -GENE) only —
ExpressionDecoder is out of scope (P4-6).
"""

from __future__ import annotations

import json
import time
from typing import Any

import gradio as gr
import spaces
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_ID = "google/cellgemma-e4b"

# Card preamble — keep word-for-word (CellGemma is non-conversational).
PREAMBLE = (
    "Examine how the single-cell sample, captured in 'Source:', responds "
    "transcriptionally to the perturbation under the stated experimental "
    "conditions. You are given the dataset-wide average prediction in 'Mean "
    "Global prediction:' and you need to predict the residual from that mean "
    "to the true final expression."
)

# ZeroGPU daily quota counts this reservation, not wall_sec. Keep close to real generate
# (~15s measured in P4-3) with headroom; 180 burned ~2 contacts/day in practice.
GPU_DURATION_SEC = 60

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
model = AutoModelForCausalLM.from_pretrained(
    MODEL_ID,
    torch_dtype=torch.bfloat16,
    device_map="auto",
).eval()


def build_prompt(genes: str, perturbation: str, mean_global: str) -> str:
    source = " ".join(genes.split())
    mean = " ".join(mean_global.split()) if mean_global.strip() else source
    pert = perturbation.strip() or (
        "Perturbation name: tectonic_edge\n"
        "Perturbation class: artistic_signal_proxy\n"
        "Intensity: 0.76"
    )
    return (
        f"{PREAMBLE}\n\n{pert}\n\n"
        f"Source: {source}\n\n"
        f"Mean Global prediction: {mean}\n"
        "Target: "
    )


def wrap_turn(prompt: str) -> str:
    # Gemma 4 turn format from the model card; tokenize with add_special_tokens=False.
    return f"<bos><|turn>user\n{prompt}<turn|>\n<|turn>model\n"


@spaces.GPU(duration=GPU_DURATION_SEC)
def respond(
    genes: str,
    perturbation: str,
    mean_global: str = "",
    max_new_tokens: int = 256,
    temperature: float = 0.7,
) -> str:
    """Stage-1 generate. Returns a JSON string for easy Gradio Client parsing."""
    if not genes or not genes.strip():
        return json.dumps({"error": "genes required"}, ensure_ascii=False)

    max_new_tokens = int(max(16, min(int(max_new_tokens), 1024)))
    temperature = float(max(0.01, min(float(temperature), 1.5)))

    prompt = build_prompt(genes, perturbation, mean_global)
    wrapped = wrap_turn(prompt)
    inputs = tokenizer(
        wrapped,
        return_tensors="pt",
        add_special_tokens=False,
    )
    inputs = {k: v.to(model.device) for k, v in inputs.items()}
    n_prompt = int(inputs["input_ids"].shape[1])

    eot_id = tokenizer.convert_tokens_to_ids("<turn|>")
    t0 = time.perf_counter()
    with torch.no_grad():
        outputs = model.generate(
            **inputs,
            max_new_tokens=max_new_tokens,
            do_sample=True,
            temperature=temperature,
            pad_token_id=tokenizer.pad_token_id,
            eos_token_id=[tokenizer.eos_token_id, eot_id],
        )
    wall = time.perf_counter() - t0
    text = tokenizer.decode(
        outputs[0, inputs["input_ids"].shape[1] :],
        skip_special_tokens=True,
    ).strip()

    payload: dict[str, Any] = {
        "text": text,
        "wall_sec": round(wall, 3),
        "gpu_duration_budget_sec": GPU_DURATION_SEC,
        "n_prompt_tokens": n_prompt,
        "max_new_tokens": max_new_tokens,
        "temperature": temperature,
        "model_id": MODEL_ID,
    }
    return json.dumps(payload, ensure_ascii=False)


demo = gr.Interface(
    fn=respond,
    inputs=[
        gr.Textbox(
            label="genes",
            lines=6,
            placeholder="VIM THY1 PDGFRA COL1A1 … (ranked Source)",
        ),
        gr.Textbox(
            label="perturbation",
            lines=4,
            value=(
                "Perturbation name: tectonic_edge\n"
                "Perturbation class: artistic_signal_proxy\n"
                "Intensity: 0.76"
            ),
        ),
        gr.Textbox(
            label="mean_global",
            lines=3,
            placeholder="Optional; empty copies genes",
        ),
        gr.Slider(16, 1024, value=256, step=16, label="max_new_tokens"),
        gr.Slider(0.1, 1.5, value=0.7, step=0.05, label="temperature"),
    ],
    outputs=gr.Textbox(label="json"),
    title="CellGemma Ray — Stage 1",
    description=(
        "ZeroGPU Space for Ray. Returns ranked +/-GENE residual DEGs. "
        f"@spaces.GPU duration budget = {GPU_DURATION_SEC}s per call."
    ),
    api_name="respond",
)

if __name__ == "__main__":
    demo.queue().launch()
