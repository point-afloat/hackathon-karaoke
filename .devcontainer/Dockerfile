FROM mcr.microsoft.com/devcontainers/typescript-node:1-22

ARG NVIM_VERSION=v0.12.2
ARG LAZYGIT_VERSION=0.56.0

# Tools Neovim/Mason/treesitter/luarocks need. The yarn apt source shipped in some
# base images has an expired key and breaks `apt-get update`.
RUN rm -f /etc/apt/sources.list.d/yarn.list && apt-get update && export DEBIAN_FRONTEND=noninteractive \
    && apt-get install -y --no-install-recommends curl ca-certificates gnupg git unzip gcc g++ make ripgrep fd-find lua5.1 liblua5.1-0-dev luarocks \
    && rm -rf /var/lib/apt/lists/*

# Neovim from the official release tarball (same version as the host).
RUN arch="$(dpkg --print-architecture)"; \
    case "$arch" in amd64) pkg=nvim-linux-x86_64;; arm64) pkg=nvim-linux-arm64;; esac; \
    curl -fsSL "https://github.com/neovim/neovim/releases/download/${NVIM_VERSION}/${pkg}.tar.gz" | tar -xz -C /opt \
    && ln -s "/opt/${pkg}/bin/nvim" /usr/local/bin/nvim

# lazygit from the official release tarball (same version as the host).
RUN arch="$(dpkg --print-architecture)"; \
    case "$arch" in amd64) la=x86_64;; arm64) la=arm64;; esac; \
    curl -fsSL "https://github.com/jesseduffield/lazygit/releases/download/v${LAZYGIT_VERSION}/lazygit_${LAZYGIT_VERSION}_Linux_${la}.tar.gz" \
    | tar -xz -C /usr/local/bin lazygit

# Formatter used by conform.nvim for ts/js/json/css/html.
RUN npm install -g prettier@3.10.2
