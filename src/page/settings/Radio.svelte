<script lang="ts">
let {
  name,
  value,
  label,
  checked,
  change,
  disabled = false,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  change: (event: Event) => void;
  disabled?: boolean;
} = $props();
</script>

<label class="check" class:disabled={disabled}>
  <input type="radio" {name} {value} {checked} {disabled} onchange={change}>
  <span>{label}</span>
</label>
