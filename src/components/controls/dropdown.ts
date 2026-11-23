class GlassDropdown extends HTMLElement {
	#connection?: AbortController;

	connectedCallback() {
		this.#connection = new AbortController();
		const { signal } = this.#connection;
		void import("./dropdown-client").then(
			({ connect }) => {
				if (!signal.aborted) {
					connect(this, signal);
				}
			},
			() => {
				// Keep the native select usable if the enhancement cannot be downloaded.
			},
		);
	}

	disconnectedCallback() {
		this.#connection?.abort();
	}
}

customElements.define("glass-dropdown", GlassDropdown);
