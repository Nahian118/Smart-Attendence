"""InsightFace ArcFace embedding + SCRFD face detection."""
import numpy as np


class ArcFaceRecognizer:
    def __init__(self, model_name: str = "buffalo_l", device: str = "cuda",
                 det_size: tuple[int, int] = (640, 640)):
        import insightface
        ctx_id = 0 if device == "cuda" else -1
        self.app = insightface.app.FaceAnalysis(name=model_name)
        self.app.prepare(ctx_id=ctx_id, det_size=det_size)

    def detect_and_embed(self, crop: np.ndarray):
        """Return list of (bbox, normalized_512d_embedding, det_score)."""
        faces = self.app.get(crop)
        out = []
        for f in faces:
            emb = f.normed_embedding  # already L2-normalized, 512-d
            out.append((f.bbox.astype(int), emb, float(f.det_score)))
        return out
