<script lang="ts">
let { title, hint }: { title: string; hint: string } = $props();
</script>

<legend>
  {title}
  <span class="info" role="img" aria-label={hint} title={hint}>i</span>
</legend>

<style>
/* An info glyph after a legend; its title and label carry the hint. */
.info {
  display: inline-grid;
  place-items: center;
  box-sizing: border-box;
  width: 0.9rem;
  height: 0.9rem;
  margin-inline-start: 0.2rem;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 0.65rem;
  font-style: italic;
  line-height: 1;
  vertical-align: 0.1em;
  cursor: help;
  opacity: 0.8;
}
</style>
