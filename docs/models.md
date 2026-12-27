# Monitoring model record

Models are bundled directly in web/public and served from the same origin. The MediaPipe tasks-vision WASM runtime is copied from the lockfile installation during prebuild. Candidate frames for inference stay in the browser. Higher-level recording and authorized live video are separate disclosed paths.

|File|Model artifact|SHA-256|
|---|---|---|
|face.tflite|[BlazeFace short range float16 v1](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite)|B4578F35940BF5A1A655214A1CCE5CAB13EBA73C1297CD78E1A04C2380B0152F|
|objects.tflite|[EfficientDet Lite0 int8 v1](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite)|0720BF247BD76E6594EA28FA9C6F7C5242BE774818997DBBEFFC4DA460C723BB|

The client periodically samples the video. It logs prolonged missing faces, multiple detections, selected object labels, low brightness and possible stalls. The optional labels are book, laptop and cell phone. A lateral nose/eye offset heuristic is contextual only. It has no calibrated angle, gaze or intent meaning. Loud waveform peaks are a noise heuristic. No voice recognition, speaker identification or emotion inference occurs. Explicit browser permission, not a model prediction, authorizes devices.

**Evaluation performed** • An isolated Chromium session supplied an original synthetic portrait as a moving stream with synthetic sound. Camera calibration observed a single face. The Ultra path loaded both local detector tasks. The exercise also verified recording retrieval and remote decoding. No measured object accuracy, fairness or real-device calibration follows from this test.

**Required evaluation before operational use** • Obtain informed permission for an independent dataset, separate consent records from labels, include representative camera quality, lighting, compression, distance, movement and accessibility scenarios. Define expected events and annotated intervals with two independent reviewers and a resolution procedure. Use separate tuning and held-out subjects. Measure per-class precision, recall, missed intervals, false alerts per hour, interruption duration, frame rate, CPU, memory, power use and distribution across consented groups with confidence intervals. Review false positives with human reviewers. Define release thresholds with the institution, freeze model hashes and track drift and appeals. Never infer group attributes from images. Suspend a detector if its evidence quality is inadequate. Confirm model redistribution terms before shipping commercially.
