<template>
    <div id="loader-container">
        <ProgressSpinner strokeWidth="5" fill="#f2f2f2" animationDuration=".8s"/>  
    </div>
</template>

<style>
    #loader-container {
        position:absolute; 
        z-index:25; 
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
</style>