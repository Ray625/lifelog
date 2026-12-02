<script setup lang="ts">
import type { Category } from '@/domain/fitness'
defineProps<{ modelValue: string; categories: Category[] }>()
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()
</script>
<template>
  <div class="field">
    <span>分類</span>
    <div class="category-tabs" role="group" aria-label="分類">
      <button
        v-for="category in categories"
        :key="category.id"
        type="button"
        :aria-pressed="modelValue === category.id"
        @click="emit('update:modelValue', category.id)"
      >
        {{ category.name }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.category-tabs {
  display: flex;
  gap: 4px;
}
.category-tabs button {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  padding: 9px 2px;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
  font-size: 0.85rem;
}
.category-tabs button[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-on-primary);
  border-color: var(--color-primary);
}
</style>
