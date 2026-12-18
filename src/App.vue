<script>
	import { mqttDisconnect } from "@/utils/cloud.js";
	export default {
		onLaunch: function() {
			console.log('App Launch')
		},
		onShow: function() {
			console.log('App Show')
		},
		onHide: function() {
			// 兜底: 部分机型应用退后台可能不触发页面 onHide, 这里直接断开 MQTT 连接省额度
			try { mqttDisconnect(); } catch (e) {}
			console.log('App Hide')
		}
	}
</script>

<style>
	page {
		background-color: #0E1116;
		-webkit-text-size-adjust: 100%;
		text-size-adjust: 100%;
	}
</style>
