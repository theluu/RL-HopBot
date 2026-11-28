"""Actor-critic network: small CNN over the cell grid + the state vector."""
from pathlib import Path

import torch
from torch import nn

from .actions import NUM_ACTIONS
from .env import CHANNELS, COLS, ROWS

DEFAULT_MODEL = Path(__file__).resolve().parents[1] / "trained_models" / "hopbot.pt"


class Policy(nn.Module):
    def __init__(self, num_actions: int = NUM_ACTIONS, vec_dim: int = 6):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv2d(CHANNELS, 16, 4, stride=2), nn.ReLU(),
            nn.Conv2d(16, 32, 3, stride=2), nn.ReLU(),
            nn.Flatten(),
        )
        with torch.no_grad():
            n = self.conv(torch.zeros(1, CHANNELS, ROWS, COLS)).shape[1]
        self.fc = nn.Sequential(nn.Linear(n + vec_dim, 256), nn.ReLU())
        self.actor = nn.Linear(256, num_actions)
        self.critic = nn.Linear(256, 1)
        nn.init.orthogonal_(self.actor.weight, 0.01)
        nn.init.zeros_(self.actor.bias)

    def forward(self, grid: torch.Tensor, vec: torch.Tensor):
        h = self.fc(torch.cat([self.conv(grid), vec], 1))
        return self.actor(h), self.critic(h).squeeze(1)


def load_policy(path=DEFAULT_MODEL, device="cpu") -> Policy:
    data = torch.load(path, map_location=device, weights_only=True)
    p = Policy()
    p.load_state_dict(data["model"] if "model" in data else data)
    return p.eval()
