# Toolchain for the guardadito program: Rust + Solana CLI (from the official
# Anchor image) with the Anchor CLI version pinned in Anchor.toml.
FROM solanafoundation/anchor:v1.0.2
ARG ANCHOR_VERSION=1.2.2
RUN cargo install anchor-cli --version ${ANCHOR_VERSION} --locked --force \
 && anchor --version
WORKDIR /work
