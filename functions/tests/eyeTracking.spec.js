import { jest } from '@jest/globals';

const mockSet = jest.fn();
const mockGet = jest.fn();
const mockTransactionGet = jest.fn();
const mockTransactionSet = jest.fn();
const mockTransactionDelete = jest.fn();
const mockRunTransaction = jest.fn((callback) => callback({
  get: mockTransactionGet,
  set: mockTransactionSet,
  delete: mockTransactionDelete,
}));
const mockDoc = jest.fn(() => ({
  set: mockSet,
  get: mockGet,
  id: 'mock-calib-id',
}));
const mockCollection = jest.fn(() => ({
  doc: mockDoc,
}));

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  admin: {
    firestore: Object.assign(jest.fn().mockReturnValue({
      collection: mockCollection,
      runTransaction: mockRunTransaction,
    }), {
      FieldValue: {
        serverTimestamp: jest.fn().mockReturnValue('mock-timestamp')
      },
      Timestamp: { fromMillis: jest.fn((value) => value) }
    })
  },
  functions: {
    onRequest: jest.fn((opts) => opts?.handler || opts),
    onCall: jest.fn((opts) => opts.handler),
    https: { HttpsError: class HttpsError extends Error {
      constructor(code, message) { super(message); this.code = code; }
    } },
  },
}));

const { receiveCalibration, getCalibrationConfig, createCalibrationGrant } = await import('../src/https/eyeTracking.js');
const token = 'a'.repeat(64);
const authorization = () => `Bearer ${token}`;

describe('eyeTracking.js', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockReset();
    mockSet.mockReset();
    mockTransactionGet.mockReset().mockResolvedValue({
      exists: true,
      data: () => ({ userId: 'user-123', studyId: 'study-1', expiresAt: { toMillis: () => Date.now() + 10000 } }),
    });
  });

  describe('createCalibrationGrant', () => {
    it('binds a grant to an authenticated study participant', async () => {
      mockGet.mockResolvedValueOnce({
        exists: true,
        data: () => ({ testType: 'USER', studyRoleMap: { 'user-123': 5 } }),
      });
      const result = await createCalibrationGrant({
        auth: { uid: 'user-123', token: { firebase: { sign_in_provider: 'anonymous' } } },
        data: { studyId: 'study-1' },
      });
      expect(result.token).toMatch(/^[a-f0-9]{64}$/);
      expect(mockSet).toHaveBeenCalledWith(expect.objectContaining({
        userId: 'user-123', studyId: 'study-1',
      }));
      expect(mockDoc).not.toHaveBeenCalledWith(result.token);
    });

    it('rejects users without study access', async () => {
      mockGet.mockResolvedValueOnce({
        exists: true, data: () => ({ testType: 'USER', studyRoleMap: {} }),
      });
      await expect(createCalibrationGrant({
        auth: { uid: 'other', token: { firebase: { sign_in_provider: 'anonymous' } } },
        data: { studyId: 'study-1' },
      })).rejects.toMatchObject({ code: 'permission-denied' });
      expect(mockSet).not.toHaveBeenCalled();
    });
  });

  describe('receiveCalibration', () => {
    it('returns 405 if not POST', async () => {
      const req = { method: 'GET' };
      const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
      
      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(405);
      expect(res.send).toHaveBeenCalledWith('Method Not Allowed');
    });

    it('returns 400 if session_id is missing', async () => {
      const req = { method: 'POST', body: {}, get: authorization };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      
      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'session_id is required' });
    });

    it('returns 400 if fixed_points is not an array', async () => {
      const req = { method: 'POST', body: { session_id: 'session-123' }, get: authorization };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'fixed_points must be an array' });
      expect(mockSet).not.toHaveBeenCalled();
    });

    it('returns 400 if calib_points is not an array', async () => {
      const req = { method: 'POST', body: { session_id: 'session-123', fixed_points: [] }, get: authorization };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'calib_points must be an array' });
      expect(mockSet).not.toHaveBeenCalled();
    });

    it('saves calibration to calibrations collection and returns 200 with calibrationId', async () => {
      const fixedPoints = [[100, 200]];
      const calibPoints = [[102, 198]];
      const req = {
        method: 'POST',
        get: authorization,
        body: {
          session_id: 'session-123',
          screen_height: 1080,
          screen_width: 1920,
          k: 5,
          model: 'ridge',
          study_id: 'forged-study',
          user_id: 'forged-user',
          timestamp: 1700000000,
          fixed_points: fixedPoints,
          calib_points: calibPoints,
        },
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await receiveCalibration(req, res);

      expect(mockCollection).toHaveBeenCalledWith('calibrations');
      expect(mockTransactionSet).toHaveBeenCalledWith(expect.anything(), {
        sessionId: 'session-123',
        screenHeight: 1080,
        screenWidth: 1920,
        k: 5,
        model: 'ridge',
        userId: 'user-123',
        studyId: 'study-1',
        timestamp: 1700000000,
        fixedPoints,
        calibPoints,
        createdAt: 'mock-timestamp',
      });
      expect(mockTransactionDelete).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Calibration saved successfully',
        calibrationId: 'mock-calib-id',
      });
    });

    it('handles exceptions correctly', async () => {
      const req = {
        method: 'POST',
        get: authorization,
        body: {
          session_id: 'session-error',
          fixed_points: [],
          calib_points: [],
        },
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      mockTransactionGet.mockRejectedValueOnce(new Error('Calib Error'));

      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Calib Error' });
    });

    it('rejects absent and expired grants without writing', async () => {
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const req = {
        method: 'POST',
        get: () => '',
        body: { session_id: 'session-1', fixed_points: [], calib_points: [] },
      };
      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(401);
      mockTransactionGet.mockResolvedValueOnce({
        exists: true, data: () => ({ expiresAt: { toMillis: () => Date.now() - 1 } }),
      });
      await receiveCalibration({ ...req, get: authorization }, res);
      expect(res.status).toHaveBeenLastCalledWith(401);
      expect(mockTransactionSet).not.toHaveBeenCalled();
      expect(mockTransactionDelete).not.toHaveBeenCalled();
    });

    it('rejects a grant after it has been consumed', async () => {
      const req = {
        method: 'POST',
        get: authorization,
        body: { session_id: 'session-1', fixed_points: [], calib_points: [] },
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await receiveCalibration(req, res);
      mockTransactionGet.mockResolvedValueOnce({ exists: false, data: () => undefined });
      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenLastCalledWith(401);
      expect(mockTransactionSet).toHaveBeenCalledTimes(1);
      expect(mockTransactionDelete).toHaveBeenCalledTimes(1);
    });
  });

  describe('getCalibrationConfig', () => {
    it('returns 405 if not GET', async () => {
        const req = { method: 'POST' };
        const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
        
        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(405);
        expect(res.send).toHaveBeenCalledWith('Method Not Allowed');
    });

    it('returns 400 if testId is missing', async () => {
        const req = { method: 'GET', query: {} };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
        
        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ error: 'testId is required' });
    });

    it('returns 404 if test not found', async () => {
        const req = { method: 'GET', query: { testId: 'not-exist' } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        mockGet.mockResolvedValueOnce({ exists: false });

        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ error: 'Test not found' });
    });

    it('returns 404 if config is missing', async () => {
        const req = { method: 'GET', query: { testId: 'no-config' } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        mockGet.mockResolvedValueOnce({ exists: true, data: () => ({ calibrationConfig: null }) });

        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ error: 'Calibration config not found in test' });
    });

    it('returns config data correctly', async () => {
        const req = { method: 'GET', query: { testId: 'has-config' } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        mockGet.mockResolvedValueOnce({ exists: true, data: () => ({ calibrationConfig: { color: 'blue' } }) });

        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ testId: 'has-config', calibrationConfig: { color: 'blue' } });
    });
  });
});
