<template>
    <div id="loader-container">
        <ProgressSpinner strokeWidth="5" fill="#f2f2f2" animationDuration=".8s"/>  
        <div v-if="isTraj == 'true'" id="traj_label">Loading trajectory, depending on the size, this process can take a while</div>
    </div>
</template>

<script>
export default {
  props: ["isTraj"],
  setup(props) {

  }
}
</script>

<style>
    #loader-container {
        position:absolute; 
        z-index:50000; 
        background:#fff; 
        width:100vw; 
        height: 100vh;
    }
    #loader-container .p-progress-spinner { 
        width:50px;
        height:50px;
        position: absolute;
        top: 1rem;
        left: 1rem;
    }
    #traj_label {
        position: absolute;
        top: 2rem;
        left: 5rem;
        color:var(--common-grey)
    }
</style>