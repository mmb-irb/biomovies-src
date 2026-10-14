<template>
    <!-- Shown while a project loads (Home.vue right after a file is chosen, then Main.vue until the stage is ready):
         the same editor picture and dialog style as the start screen, so the switch from Home to Main is hidden. -->
    <div id="loader-container">
        <EditorBackdrop />
        <div class="ss-dialog loader-dialog">
            <StartBanner />
            <div class="loader-body">
                <ProgressSpinner strokeWidth="5" animationDuration=".8s" class="loader-spinner" />
                <div>
                    <div class="loader-title">{{ message || 'Loading project…' }}</div>
                    <div v-if="isTraj == 'true' && !hideNote" class="loader-note">Loading trajectory: depending on its size, this can take a while.</div>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import EditorBackdrop from '@/components/common/EditorBackdrop'
import StartBanner from '@/components/common/StartBanner'

export default {
  components: { EditorBackdrop, StartBanner },
  props: ["isTraj", "message", "hideNote"]
}
</script>

<style>
    #loader-container {
        position: fixed;
        inset: 0;
        z-index: 50000;
    }
    .loader-dialog { width: 460px; }
    .loader-body { display: flex; align-items: center; gap: 18px; padding: 20px 26px 24px; }
    .loader-spinner.p-progress-spinner { width: 42px; height: 42px; margin: 0; flex: 0 0 auto; }
    .loader-spinner .p-progress-spinner-circle { stroke: #8aa596 !important; }
    .loader-title { font-size: 15px; color: #e6e6e6; }
    .loader-note { margin-top: 4px; font-size: 12px; color: #9a9a9d; }
</style>
