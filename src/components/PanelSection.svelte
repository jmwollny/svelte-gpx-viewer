<script>
  export let title;
</script>

<section>
  <h2>{title}</h2>
  <slot />
</section>

<style>
  section {
    background: var(--cds-ui-01, #f4f4f4);
    padding: 1rem;
  }

  h2 {
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.32px;
    text-transform: uppercase;
    color: var(--cds-text-02, #525252);
    margin-bottom: 0.75rem;
  }
</style>
