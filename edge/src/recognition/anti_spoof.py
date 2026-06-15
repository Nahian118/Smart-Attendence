"""Liveness / anti-spoofing gate.

PRD §6.3: liveness threshold = 0.80 (configurable via LIVENESS_THRESHOLD env var
or camera_config.yaml). Catches printed photos and screen-replay attacks.
"""
import os
import numpy as np


class AntiSpoofChecker:
    def __init__(self, model_path: str | None = None, threshold: float | None = None):
        # PRD §6.3: 0.80 default; override via LIVENESS_THRESHOLD env var or config
        if threshold is None:
            threshold = float(os.getenv("LIVENESS_THRESHOLD", "0.80"))
        self.threshold = threshold
        self.session = None
        if model_path and os.path.exists(model_path):
            import onnxruntime as ort
            self.session = ort.InferenceSession(
                model_path,
                providers=["CUDAExecutionProvider", "CPUExecutionProvider"]
            )
        elif model_path:
            import logging
            logging.getLogger(__name__).warning(
                f"Anti-spoof model not found at {model_path!r}; "
                "running in pass-through mode (all faces treated as live)."
            )

    def check(self, face_crop: np.ndarray) -> tuple[bool, float]:
        """Returns (is_live, score). Score < threshold → spoof."""
        score = self._infer(face_crop)
        return score >= self.threshold, round(score, 4)

    def _infer(self, face_crop: np.ndarray) -> float:
        if self.session is None:
            # No model loaded → pass-through (configure weights/antispoof.onnx in production)
            return 1.0
        import cv2
        img = cv2.resize(face_crop, (80, 80)).astype(np.float32) / 255.0
        img = np.transpose(img, (2, 0, 1))[None, ...]
        out = self.session.run(None, {self.session.get_inputs()[0].name: img})[0]
        probs = np.exp(out[0]) / np.exp(out[0]).sum()
        return float(probs[1])  # P(live)
