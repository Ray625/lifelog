<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import { useFitnessStore } from '@/stores/fitness'
import type { Workout } from '@/domain/fitness'

const props = defineProps<{ anchor?: HTMLElement; query: string }>()
const position = ref<CSSProperties>({})
const panel = ref<HTMLElement>()
function outside(event: PointerEvent) {
  if (
    event.target instanceof Node &&
    !props.anchor?.contains(event.target) &&
    !panel.value?.contains(event.target)
  )
    emit('close')
}
function updatePosition() {
  const rect = props.anchor?.getBoundingClientRect()
  if (!rect) return
  const panelRight = Math.min(window.innerWidth - 20, window.innerWidth / 2 + 220)
  position.value = {
    '--search-top': `${rect.bottom + 12}px`,
    left: `${panelRight - Math.min(window.innerWidth - 40, 440)}px`,
  }
}
onMounted(() => {
  updatePosition()
  window.addEventListener('resize', updatePosition)
  window.addEventListener('scroll', updatePosition, true)
  document.addEventListener('pointerdown', outside)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updatePosition)
  window.removeEventListener('scroll', updatePosition, true)
  document.removeEventListener('pointerdown', outside)
})
const emit = defineEmits<{ close: []; select: [workout: Workout] }>()
const store = useFitnessStore()
const limit = ref(50)
watch(
  () => props.query,
  () => {
    limit.value = 50
  },
)
function select(workout: Workout) {
  emit('select', workout)
}
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase()
const terms = computed(() => normalize(props.query).trim().split(/\s+/).filter(Boolean))
const results = computed(() => {
  if (!terms.value.length) return []
  return store.data.workouts
    .filter((workout) => {
      const text = normalize(
        `${workout.exerciseName}\n${workout.notes ?? ''}\n${workout.categoryName}`,
      )
      return terms.value.every((term) => text.includes(term))
    })
    .sort((a, b) => b.date.localeCompare(a.date))
})
</script>

<template>
  <Teleport to="body">
    <section
      ref="panel"
      class="workout-search"
      :style="position"
      aria-label="搜尋紀錄"
      @keydown.esc="emit('close')"
    >
      <div v-if="terms.length" class="stack search-results-panel">
        <p class="muted" role="status">
          {{ results.length ? `${results.length} 筆紀錄` : '沒有符合的紀錄' }}
        </p>
        <div class="stack search-results">
          <button
            v-for="workout in results.slice(0, limit)"
            :key="workout.id"
            type="button"
            class="card search-result"
            @click="select(workout)"
          >
            <span class="result-date">{{ workout.date }} · {{ workout.categoryName }}</span>
            <strong>{{ workout.exerciseName }}</strong>
            <span class="result-detail"
              >{{ workout.weightMode === 'each' ? '左右各' : '總重' }}
              <template v-if="workout.mode === 'simple'"
                >{{ workout.weight }} kg / {{ workout.count }} 組</template
              >
              <template v-else
                >{{ workout.count }} 組 ·
                {{
                  workout.sets.map((set) => `${set.weight} kg × ${set.reps}`).join('、')
                }}</template
              >
            </span>
            <span v-if="workout.notes" class="result-notes">{{ workout.notes }}</span>
          </button>
        </div>
        <button
          v-if="results.length > limit"
          type="button"
          class="ui-button ui-button--secondary"
          @click="limit += 50"
        >
          顯示更多
        </button>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.workout-search {
  position: fixed;
  top: var(--search-top, 72px);
  width: min(calc(100% - 40px), 440px);
  max-height: calc(100dvh - var(--search-top, 72px) - 20px);
  min-width: 0;
  z-index: 15;
  display: grid;
}
.search-results-panel {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px;
  gap: 10px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
  box-shadow: 0 8px 28px var(--shadow-color);
}
.search-results {
  gap: 8px;
}
.search-result {
  display: grid;
  gap: 5px;
  width: 100%;
  min-width: 0;
  padding: 12px;
  text-align: left;
  font: inherit;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.result-date,
.result-detail,
.result-notes {
  font-size: 0.8rem;
  color: var(--color-muted);
}
.result-notes {
  white-space: pre-wrap;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
