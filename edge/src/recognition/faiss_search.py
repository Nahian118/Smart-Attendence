"""FAISS cosine-similarity index over enrolled embeddings (synced from backend)."""
import numpy as np


class FaissSearch:
    def __init__(self, threshold: float = 0.82):
        import faiss
        self.faiss = faiss
        self.threshold = threshold
        self.index = None
        self.id_map: list[str] = []

    def build(self, embeddings: np.ndarray, employee_ids: list[str]):
        """embeddings: (N, 512) L2-normalized. Inner product == cosine sim."""
        d = embeddings.shape[1]
        self.index = self.faiss.IndexFlatIP(d)
        self.index.add(embeddings.astype(np.float32))
        self.id_map = employee_ids

    def search(self, embedding: np.ndarray) -> tuple[str | None, float]:
        if self.index is None or self.index.ntotal == 0:
            return None, 0.0
        q = embedding.astype(np.float32).reshape(1, -1)
        sims, idx = self.index.search(q, 1)
        sim = float(sims[0][0])
        if sim < self.threshold:
            return None, sim
        return self.id_map[int(idx[0][0])], sim
