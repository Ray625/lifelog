<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Sortable from 'sortablejs'
import { useWorkoutOrderStore } from '@/stores/workoutOrder'
import { useFitnessStore } from '@/stores/fitness'
import { isBodyWeight, localDate, type Workout } from '@/domain/fitness'
import ActionMenu from '@/components/common/ActionMenu.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import HeaderButton from '@/components/common/HeaderButton.vue'
import FixedModal from '@/components/common/FixedModal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import WorkoutEditor from '@/components/fitness/WorkoutEditor.vue'
import WorkoutSearch from '@/components/fitness/WorkoutSearch.vue'
const store = useFitnessStore()
const order = useWorkoutOrderStore()
const recordsList = ref<HTMLElement>()
const searchOpen = ref(false)
const searchAnchor = ref<HTMLElement>()
const searchQuery = ref('')
function closeSearch() {
  searchOpen.value = false
  searchQuery.value = ''
}
function toggleSearch() {
  if (searchOpen.value) {
    closeSearch()
    return
  }
  searchOpen.value = true
}
async function selectSearchResult(workout: Workout) {
  closeSearch()
  store.selectedDate = workout.date
  await nextTick()
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  const card = Array.from(
    recordsList.value?.querySelectorAll<HTMLElement>('[data-workout-id]') ?? [],
  ).find((element) => element.dataset.workoutId === workout.id)
  card?.focus({ preventScroll: true })
  card?.scrollIntoView({ block: 'center' })
}
let sortable: Sortable | undefined
let previewObserver: MutationObserver | undefined
function stopPreviewObserver() {
  previewObserver?.disconnect()
  previewObserver = undefined
}
watch(
  () => order.editing,
  async (editing) => {
    stopPreviewObserver()
    sortable?.destroy()
    sortable = undefined
    if (!editing) return
    await nextTick()
    if (!order.editing || !recordsList.value) return
    sortable = new Sortable(recordsList.value, {
      draggable: '.workout',
      delay: 250,
      delayOnTouchOnly: true,
      touchStartThreshold: 5,
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150,
      forceFallback: true,
      fallbackOnBody: true,
      fallbackTolerance: 4,
      scrollSensitivity: 100,
      ghostClass: 'workout--ghost',
      onStart: () => {
        order.dragging = true
        const preview = Sortable.ghost
        if (!preview) return
        const lockHorizontalPosition = () => {
          const transform = new DOMMatrix(preview.style.transform || undefined)
          if (transform.e === 0) return
          transform.e = 0
          preview.style.transform = transform.toString()
        }
        lockHorizontalPosition()
        previewObserver = new MutationObserver(lockHorizontalPosition)
        previewObserver.observe(preview, { attributes: true, attributeFilter: ['style'] })
      },
      onEnd: (event) => {
        stopPreviewObserver()
        order.dragging = false
        const { oldIndex, newIndex, item, from } = event
        if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return
        // Restore Sortable's DOM mutation before Vue applies the reordered draft.
        item.remove()
        from.insertBefore(item, from.children[oldIndex] ?? null)
        order.move(oldIndex, newIndex)
      },
    })
  },
)
onBeforeUnmount(() => {
  stopPreviewObserver()
  sortable?.destroy()
  order.cancel()
})
const month = ref(store.selectedDate.slice(0, 7))
watch(
  () => store.selectedDate,
  (v) => (month.value = v.slice(0, 7)),
)
const monthTitle = computed(
  () => `${Number(month.value.slice(0, 4))} 年 ${Number(month.value.slice(5))} 月`,
)
const days = computed(() => {
  const first = new Date(`${month.value}-01T12:00:00`)
  const start = new Date(first)
  start.setDate(1 - first.getDay())
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  const cellCount = Math.ceil((first.getDay() + last.getDate()) / 7) * 7
  return Array.from({ length: cellCount }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return localDate(d)
  })
})
const marked = computed(() => new Set(store.data.workouts.map((w) => w.date)))
const completed = computed(() => store.dayWorkouts.filter((w) => w.completed).length)
const recordedParts = computed(() => {
  const parts = new Map<string, string>()
  for (const workout of store.dayWorkouts) {
    if (!parts.has(workout.categoryName)) parts.set(workout.categoryName, workout.categoryColor)
  }
  return [...parts].map(([name, color]) => ({ name, color }))
})
const editing = ref<Workout>()
const copying = ref(false)
const deleting = ref<Workout>()
const weightOpen = ref(false)
const weightDeleteConfirm = ref(false)
const weightDate = ref('')
const bodyWeightInput = ref<number | string>('')
const weightError = ref('')
const dayBodyWeight = computed(() => store.data.bodyWeights?.[store.selectedDate])
function openBodyWeight() {
  weightDate.value = store.selectedDate
  bodyWeightInput.value = dayBodyWeight.value ?? ''
  weightError.value = ''
  weightOpen.value = true
}
function saveBodyWeight() {
  const value = Number(bodyWeightInput.value)
  if (!isBodyWeight(value)) {
    weightError.value = '請輸入有效體重'
    return
  }
  if (!store.saveBodyWeight(weightDate.value, value)) {
    weightError.value = store.error
    return
  }
  weightOpen.value = false
  store.message = '已儲存'
}
function deleteBodyWeight() {
  if (!weightDeleteConfirm.value || !weightOpen.value) return
  if (!store.deleteBodyWeight(weightDate.value)) {
    weightError.value = store.error
    weightDeleteConfirm.value = false
    return
  }
  weightDeleteConfirm.value = false
  weightOpen.value = false
  store.message = '已刪除'
}
watch(
  () => store.selectedDate,
  () => {
    weightOpen.value = false
    weightDeleteConfirm.value = false
  },
)
const copyOpen = ref(false)
const copyTarget = ref(localDate())
const copySource = ref('')
watch(
  () => store.ownerId,
  () => {
    closeSearch()
    editing.value = undefined
    deleting.value = undefined
    copyOpen.value = false
    weightOpen.value = false
    weightDeleteConfirm.value = false
  },
)
const monthPickerOpen = ref(false)
const pickerYear = ref(Number(month.value.slice(0, 4)))
const pickerMonth = ref(Number(month.value.slice(5)))
function openMonthPicker() {
  pickerYear.value = Number(month.value.slice(0, 4))
  pickerMonth.value = Number(month.value.slice(5))
  monthPickerOpen.value = true
}
function selectMonth() {
  const year = Number(pickerYear.value)
  const selectedMonth = Number(pickerMonth.value)
  if (
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 9999 ||
    selectedMonth < 1 ||
    selectedMonth > 12
  )
    return
  const lastDay = new Date(year, selectedMonth, 0).getDate()
  const day = Math.min(Number(store.selectedDate.slice(8)), lastDay)
  store.selectedDate = `${year}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  monthPickerOpen.value = false
}
function goToday() {
  store.selectedDate = localDate()
  month.value = localDate().slice(0, 7)
}
function moveMonth(delta: number) {
  const d = new Date(`${month.value}-01T12:00:00`)
  d.setMonth(d.getMonth() + delta)
  month.value = localDate(d).slice(0, 7)
}
function openCopy() {
  copySource.value = store.selectedDate
  copyTarget.value = localDate()
  copyOpen.value = true
}
function copyDay() {
  if (store.copyDay(copySource.value, copyTarget.value)) copyOpen.value = false
}
function edit(w: Workout, copy = false) {
  editing.value = w
  copying.value = copy
}
function remove() {
  if (
    store.mutate((d) => {
      d.workouts = d.workouts.filter((w) => w.id !== deleting.value?.id)
    })
  ) {
    deleting.value = undefined
    store.message = '已刪除'
  }
}
</script>
<template>
  <div class="stack calendar-page">
    <PageHeader title="訓練日誌" class="calendar-header">
      <template #actions>
        <div class="calendar-actions">
          <div
            ref="searchAnchor"
            class="inline-search"
            :class="{ 'inline-search--open': searchOpen }"
          >
            <label class="search-field" :aria-hidden="!searchOpen" :inert="!searchOpen">
              <span class="sr-only">搜尋關鍵字</span>
              <input
                v-model="searchQuery"
                type="search"
                placeholder="搜尋紀錄"
                :disabled="!searchOpen"
                @keydown.esc="closeSearch"
                class="search-input"
              />
            </label>
            <button
              v-if="searchOpen && searchQuery"
              type="button"
              class="icon-button search-clear"
              aria-label="清除搜尋"
              @click="searchQuery = ''"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
            <button
              type="button"
              class="icon-button search-trigger"
              aria-label="搜尋紀錄"
              :aria-expanded="searchOpen"
              :disabled="order.editing"
              @click="toggleSearch"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </button>
          </div>
          <HeaderButton class="today-button" :disabled="order.editing" @click="goToday"
            >今日</HeaderButton
          >
        </div>
      </template>
    </PageHeader>
    <WorkoutSearch
      v-if="searchOpen"
      :anchor="searchAnchor"
      :query="searchQuery"
      @close="closeSearch"
      @select="selectSearchResult"
    />
    <section class="calendar card" aria-label="訓練日曆" :inert="order.editing">
      <div class="row between month-header">
        <button type="button" class="month-trigger" aria-label="切換年月" @click="openMonthPicker">
          {{ monthTitle }} <span aria-hidden="true">⌄</span>
        </button>
        <div class="row">
          <button type="button" class="icon-button" aria-label="上個月" @click="moveMonth(-1)">
            ‹</button
          ><button type="button" class="icon-button" aria-label="下個月" @click="moveMonth(1)">
            ›
          </button>
        </div>
      </div>
      <div class="calendar-grid weekdays">
        <span v-for="day in ['日', '一', '二', '三', '四', '五', '六']" :key="day">{{ day }}</span>
      </div>
      <div class="calendar-grid">
        <button
          v-for="day in days"
          :key="day"
          type="button"
          class="day"
          :class="{
            selected: day === store.selectedDate,
            other: !day.startsWith(month),
            today: day === localDate(),
          }"
          :aria-label="day"
          :aria-pressed="day === store.selectedDate"
          :aria-current="day === localDate() ? 'date' : undefined"
          @click="store.selectedDate = day"
        >
          <span>{{ Number(day.slice(-2)) }}</span
          ><i v-if="marked.has(day)" aria-label="有紀錄"></i>
        </button>
      </div>
    </section>
    <section class="stack daily-records" aria-label="當日紀錄">
      <div class="records-summary-row">
        <div class="day-summary">
          <h2>
            {{ Number(store.selectedDate.slice(5, 7)) }} 月
            {{ Number(store.selectedDate.slice(8)) }} 日
          </h2>
          <div v-if="recordedParts.length" class="day-parts" role="group" aria-label="紀錄部位">
            <span
              v-for="part in recordedParts"
              :key="part.name"
              class="day-part"
              :style="{ '--part-color': part.color }"
              >{{ part.name }}</span
            >
          </div>
        </div>
        <div class="records-summary-actions">
          <button
            v-if="dayBodyWeight !== undefined"
            type="button"
            class="body-weight"
            :aria-label="`體重 ${dayBodyWeight} 公斤`"
            :disabled="order.editing || !store.canWrite"
            @click="openBodyWeight"
          >
            {{ dayBodyWeight }} kg
          </button>
          <p class="muted progress">{{ completed }} / {{ store.dayWorkouts.length }} 項完成</p>
          <ActionMenu
            v-if="!order.editing"
            label="當日選單"
            :items="[
              { label: '輸入體重', action: openBodyWeight, disabled: !store.canWrite },
              {
                label: '編輯順序',
                action: order.start,
                disabled: store.dayWorkouts.length < 2 || !store.canWrite,
              },
              { label: '複製課表', action: openCopy, disabled: !store.dayWorkouts.length },
            ]"
          />
        </div>
      </div>
      <div id="daily-records-list" ref="recordsList" class="stack records-list">
        <div v-if="!store.dayWorkouts.length" class="card empty">
          <p>這天還沒有紀錄, 來運動吧！</p>
        </div>
        <article
          v-for="w in order.workouts"
          :key="w.id"
          class="card workout"
          :class="{ 'workout--done': w.completed, 'workout--sorting': order.editing }"
          data-testid="workout-card"
          :data-workout-id="w.id"
          tabindex="-1"
          @click="!order.editing && store.toggle(w)"
        >
          <div class="row">
            <button
              type="button"
              v-if="!order.editing"
              class="completion-toggle"
              :aria-pressed="w.completed"
              :aria-label="`完成 ${w.exerciseName}`"
              @click.stop="store.toggle(w)"
            >
              <span v-if="w.completed" class="completion-done">Done</span>
              <span
                v-else
                class="completion-dot"
                :style="{ background: w.categoryColor }"
                aria-hidden="true"
              ></span>
            </button>
            <div class="workout-title">
              <span class="category-label">{{ w.categoryName }}</span>
              <h3>{{ w.exerciseName }}</h3>
            </div>
            <button
              v-if="order.editing"
              type="button"
              class="icon-button reorder-handle"
              :aria-label="`拖曳 ${w.exerciseName}`"
              @keydown.up.prevent="
                order.move(order.workouts.indexOf(w), order.workouts.indexOf(w) - 1)
              "
              @keydown.down.prevent="
                order.move(order.workouts.indexOf(w), order.workouts.indexOf(w) + 1)
              "
            >
              ≡
            </button>
            <ActionMenu
              v-else
              :label="`${w.exerciseName}選單`"
              @click.stop
              :items="[
                { label: '編輯', action: () => edit(w) },
                { label: '複製', action: () => edit(w, true) },
                { label: '刪除', action: () => (deleting = w), danger: true },
              ]"
            />
          </div>
          <div class="workout-details">
            <p v-if="w.mode === 'simple'">
              {{ w.weightMode === 'each' ? '左右各' : '總重' }} {{ w.weight }} kg
              <span class="detail-separator">/</span> {{ w.count }} 組
            </p>
            <template v-else
              ><p class="muted">
                {{ w.weightMode === 'each' ? '左右各重' : '總重' }} · {{ w.count }} 組
              </p>
              <div class="set-chips">
                <span v-for="(set, i) in w.sets" :key="i"
                  >{{ set.weight }} kg × {{ set.reps }}</span
                >
              </div></template
            >
            <p v-if="w.notes" class="workout-notes">{{ w.notes }}</p>
          </div>
        </article>
      </div>
    </section>
    <FixedModal
      v-if="weightOpen"
      panel-tag="form"
      label="輸入體重"
      @close="weightOpen = false"
      @submit="saveBodyWeight"
    >
      <template #header
        ><h2>輸入體重</h2>
        <button type="button" class="icon-button" aria-label="關閉" @click="weightOpen = false">
          ×
        </button></template
      >
      <template #body>
        <label class="field"
          >體重（kg）<input
            v-model="bodyWeightInput"
            type="number"
            min="0.1"
            max="1000"
            step="any"
            inputmode="decimal"
            required
        /></label>
        <p v-if="weightError" role="alert" class="error">{{ weightError }}</p>
      </template>
      <template #footer>
        <div :class="dayBodyWeight !== undefined ? 'two-fields' : 'stack'">
          <button
            v-if="dayBodyWeight !== undefined"
            type="button"
            class="ui-button ui-button--danger"
            @click="weightDeleteConfirm = true"
          >
            刪除
          </button>
          <button type="submit" class="ui-button ui-button--primary">儲存</button>
        </div>
      </template>
    </FixedModal>
    <ConfirmDialog
      v-if="weightDeleteConfirm"
      title="刪除體重"
      message="刪除這天的體重？"
      confirm-label="刪除"
      tone="danger"
      @cancel="weightDeleteConfirm = false"
      @confirm="deleteBodyWeight"
    />
    <FixedModal
      v-if="monthPickerOpen"
      panel-tag="form"
      label="切換年月"
      @close="monthPickerOpen = false"
      @submit="selectMonth"
    >
      <template #header
        ><h2>切換年月</h2>
        <button
          type="button"
          class="icon-button"
          aria-label="關閉"
          @click="monthPickerOpen = false"
        >
          ×
        </button></template
      >
      <template #body
        ><div class="two-fields">
          <label class="field"
            >年份<input
              v-model="pickerYear"
              type="number"
              min="1900"
              max="9999"
              required
              inputmode="numeric"
          /></label>
          <label class="field"
            >月份<select v-model="pickerMonth" aria-label="月份">
              <option v-for="m in 12" :key="m" :value="m">{{ m }} 月</option>
            </select></label
          >
        </div></template
      >
      <template #footer
        ><button type="submit" class="ui-button ui-button--primary">確定</button></template
      >
    </FixedModal>
    <WorkoutEditor v-if="editing" :source="editing" :copy="copying" @close="editing = undefined" />
    <FixedModal
      v-if="copyOpen"
      panel-tag="form"
      label="複製課表"
      @close="copyOpen = false"
      @submit="copyDay"
      ><template #header
        ><h2>複製課表</h2>
        <button type="button" class="icon-button" aria-label="關閉" @click="copyOpen = false">
          ×
        </button></template
      ><template #body
        ><label class="field"
          >日期<input
            v-model="copyTarget"
            type="date"
            required
            min="1900-01-01"
            max="9999-12-31" /></label></template
      ><template #footer
        ><button type="submit" class="ui-button ui-button--primary">複製</button></template
      ></FixedModal
    >
    <ConfirmDialog
      v-if="deleting"
      title="刪除紀錄"
      :message="deleting.exerciseName"
      tone="danger"
      confirm-label="刪除"
      @cancel="deleting = undefined"
      @confirm="remove"
    />
  </div>
</template>
<style scoped>
.calendar-header {
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 12px;
}
.calendar-header :deep(.page-header__actions) {
  min-width: 0;
  width: 100%;
}
.calendar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.inline-search {
  position: relative;
  flex: 1;
  min-width: 32px;
  height: 36px;
}
.inline-search--open:focus-within {
  border-radius: 9px;
  outline: 3px solid var(--color-focus);
  outline-offset: 3px;
}
.inline-search--open :is(input, button):focus-visible {
  outline: none;
}
.search-field {
  position: absolute;
  top: 0;
  right: 0;
  width: 32px;
  height: 36px;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 9px;
  transition:
    width 180ms ease-out,
    border-color 180ms ease-out,
    background-color 180ms ease-out;
}
.inline-search--open .search-field {
  width: 100%;
  border-color: var(--color-border);
  background: var(--color-surface);
}
.search-input {
  display: block;
  width: calc(100% - 64px);
  min-width: 0;
  height: 34px;
  border: 0;
  padding: 5px 8px;
  text-align: left;
  line-height: 24px;
  -webkit-appearance: none;
  appearance: none;
  background: transparent;
  opacity: 0;
  pointer-events: none;
}
.inline-search--open .search-input {
  opacity: 1;
  pointer-events: auto;
}
.search-input::-webkit-search-cancel-button {
  -webkit-appearance: none;
}
.search-clear {
  position: absolute;
  top: 2px;
  right: 32px;
  width: 32px;
  height: 32px;
  z-index: 1;
}
.search-trigger {
  position: absolute;
  top: 2px;
  right: 0;
  width: 32px;
  height: 32px;
  z-index: 1;
}
@media (prefers-reduced-motion: reduce) {
  .search-field {
    transition: none;
  }
}
.today-button {
  width: auto;
  padding-inline: 8px;
}
.calendar-page {
  gap: 16px;
}
.daily-records {
  gap: 8px;
}
.records-summary-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px;
}
.records-summary-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  white-space: nowrap;
  min-width: 0;
}
.body-weight {
  border: 0;
  font-family: inherit;
  padding: 3px 6px;
  margin-right: 4px;
  border-radius: 6px;
  background: var(--color-primary-light);
  color: var(--color-text);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.records-summary-actions :deep(.icon-button) {
  width: 32px;
}
@media (max-width: 360px) {
  .records-summary-row .day-summary {
    gap: 2px;
  }
  .records-summary-row .day-summary h2 {
    font-size: 0.85rem;
  }
  .records-summary-row .progress {
    font-size: 0.65rem;
  }
}
.records-list {
  gap: 8px;
}
.calendar {
  padding: 10px;
}
.month-header {
  padding: 0 4px 6px;
}
.month-trigger {
  border: 0;
  padding: 7px 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 0.9rem;
  font-weight: 700;
}
.month-trigger span {
  color: var(--color-muted);
  margin-left: 4px;
}
.month-header .icon-button {
  width: 32px;
  height: 32px;
}
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}
.weekdays {
  color: var(--color-muted);
  font-size: 0.7rem;
  text-align: center;
  margin-bottom: 5px;
}
.day {
  position: relative;
  min-width: 0;
  width: 100%;
  max-width: 36px;
  height: 32px;
  justify-self: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 0.85rem;
  display: grid;
  place-items: center;
}
.day.other {
  opacity: 0.35;
}
.day.today {
  font-weight: 800;
  color: var(--color-primary);
}
.day.selected {
  background: var(--color-primary);
  color: var(--color-on-primary);
  opacity: 1;
}
.day i {
  position: absolute;
  bottom: 5px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
}
.day-summary {
  display: flex;
  flex-wrap: wrap;
  row-gap: 2px;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}
.day-summary h2 {
  font-size: 0.9rem;
}
.day-parts {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  max-width: 100%;
}
.day-part {
  border-radius: 5px;
  padding: 2px 5px;
  max-width: 100%;
  background: color-mix(in srgb, var(--part-color) 14%, var(--color-surface));
  color: var(--color-text);
  border: 1px solid color-mix(in srgb, var(--part-color) 35%, var(--color-border));
  font-size: 0.6rem;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
}
.progress {
  font-size: 0.7rem;
}
.empty-mark {
  display: block;
  font-size: 2.2rem;
  opacity: 0.5;
  margin-bottom: 12px;
}
.empty p + p {
  margin-top: 7px;
  font-size: 0.75rem;
}
.workout {
  cursor: pointer;
  padding: 10px 12px;
}
.workout--sorting {
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.workout--sorting:active {
  cursor: grabbing;
}
.workout--ghost {
  opacity: 0.35;
}
.reorder-handle {
  touch-action: none;
  cursor: grab;
}
.completion-toggle {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
}
@media (min-width: 768px) and (hover: hover) and (pointer: fine) {
  .completion-toggle:hover {
    background: var(--color-primary-light);
  }
}
.completion-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.completion-done {
  font-size: 0.65rem;
  font-weight: 700;
}
.workout-title {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.workout-title h3 {
  overflow-wrap: anywhere;
  font-size: 0.9rem;
}
.category-label {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.65rem;
  color: var(--color-muted);
  flex-shrink: 0;
}
.workout-details {
  padding-left: 0;
  margin-top: 6px;
  font-size: 0.85rem;
}
.workout-notes {
  margin-top: 6px;
  color: var(--color-muted);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.detail-separator {
  color: var(--color-border-strong);
  padding: 0 8px;
}
.set-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.set-chips span {
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--color-primary-light);
  font-size: 0.75rem;
}
.workout--done {
  border-color: color-mix(in srgb, var(--color-primary) 30%, var(--color-border));
}
</style>
