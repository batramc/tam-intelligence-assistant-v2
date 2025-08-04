const { MCPClient } = require('@modelcontextprotocol/client');
const WebSocket = require('ws');

class AWSMCPClient {
  constructor({ serverUrl, logger }) {
    this.serverUrl = serverUrl;
    this.logger = logger;
    this.client = null;
    this.isConnected = false;
    this.connectionRetries = 0;
    this.maxRetries = 5;
  }

  async connect() {
    try {
      this.logger.info(`Connecting to AWS MCP Server at ${this.serverUrl}`);

      // Initialize MCP client with WebSocket transport
      const transport = new WebSocket(this.serverUrl);
      this.client = new MCPClient({
        transport,
        serverInfo: {
          name: 'aws-mcp-server',
          version: '1.0.0'
        }
      });

      // Setup event handlers
      this.client.on('connect', () => {
        this.isConnected = true;
        this.connectionRetries = 0;
        this.logger.info('AWS MCP Client connected successfully');
      });

      this.client.on('disconnect', () => {
        this.isConnected = false;
        this.logger.warn('AWS MCP Client disconnected');
        this.handleDisconnection();
      });

      this.client.on('error', (error) => {
        this.logger.error('AWS MCP Client error:', error);
        this.isConnected = false;
      });

      // Connect to server
      await this.client.connect();
      
      // Initialize available tools
      await this.discoverTools();

      this.logger.info('AWS MCP Client initialization completed');
      return true;

    } catch (error) {
      this.logger.error('Failed to connect to AWS MCP Server:', error);
      throw error;
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.disconnect();
      this.isConnected = false;
      this.logger.info('AWS MCP Client disconnected');
    }
  }

  async handleDisconnection() {
    if (this.connectionRetries < this.maxRetries) {
      this.connectionRetries++;
      const delay = Math.pow(2, this.connectionRetries) * 1000; // Exponential backoff
      
      this.logger.info(`Attempting to reconnect to AWS MCP Server (attempt ${this.connectionRetries}/${this.maxRetries}) in ${delay}ms`);
      
      setTimeout(async () => {
        try {
          await this.connect();
        } catch (error) {
          this.logger.error(`Reconnection attempt ${this.connectionRetries} failed:`, error);
        }
      }, delay);
    } else {
      this.logger.error('Max reconnection attempts reached for AWS MCP Server');
    }
  }

  async discoverTools() {
    if (!this.isConnected) {
      throw new Error('MCP client not connected');
    }

    try {
      const tools = await this.client.listTools();
      this.availableTools = tools;
      this.logger.info(`Discovered ${tools.length} AWS MCP tools:`, tools.map(t => t.name));
    } catch (error) {
      this.logger.error('Failed to discover AWS MCP tools:', error);
      this.availableTools = [];
    }
  }

  async callTool(toolName, parameters = {}) {
    if (!this.isConnected) {
      throw new Error('AWS MCP client not connected');
    }

    try {
      this.logger.debug(`Calling AWS MCP tool: ${toolName}`, parameters);
      const result = await this.client.callTool(toolName, parameters);
      
      if (result.isError) {
        throw new Error(`AWS MCP tool error: ${result.content}`);
      }

      return result.content;

    } catch (error) {
      this.logger.error(`AWS MCP tool call failed (${toolName}):`, error);
      throw error;
    }
  }

  // AWS-specific convenience methods

  async getCostAndUsage({ accountId, granularity = 'MONTHLY', startDate, endDate, groupBy = [], metrics = ['BlendedCost'] }) {
    return await this.callTool('getCostAndUsage', {
      accountId,
      granularity,
      startDate,
      endDate,
      groupBy,
      metrics
    });
  }

  async getTrustedAdvisorChecks({ accountId, category }) {
    return await this.callTool('getTrustedAdvisorChecks', {
      accountId,
      category
    });
  }

  async getReservedInstanceRecommendations({ accountId, service }) {
    return await this.callTool('getReservedInstanceRecommendations', {
      accountId,
      service
    });
  }

  async getSavingsPlansRecommendations({ accountId, paymentOption, term }) {
    return await this.callTool('getSavingsPlansRecommendations', {
      accountId,
      paymentOption,
      term
    });
  }

  async getEC2Instances({ accountId, region }) {
    return await this.callTool('getEC2Instances', {
      accountId,
      region
    });
  }

  async getRDSInstances({ accountId, region }) {
    return await this.callTool('getRDSInstances', {
      accountId,
      region
    });
  }

  async getCloudWatchMetrics({ accountId, namespace, metricName, dimensions, startTime, endTime, statistic }) {
    return await this.callTool('getCloudWatchMetrics', {
      accountId,
      namespace,
      metricName,
      dimensions,
      startTime,
      endTime,
      statistic
    });
  }

  async getHealthEvents({ accountId }) {
    return await this.callTool('getHealthEvents', {
      accountId
    });
  }

  async getSupportCases({ accountId, includeCommunications = false, severityCodeFilter }) {
    return await this.callTool('getSupportCases', {
      accountId,
      includeCommunications,
      severityCodeFilter
    });
  }

  async getSecurityHubFindings({ accountId, region, severity, productArn }) {
    return await this.callTool('getSecurityHubFindings', {
      accountId,
      region,
      severity,
      productArn
    });
  }

  async getConfigCompliance({ accountId, region, complianceType }) {
    return await this.callTool('getConfigCompliance', {
      accountId,
      region,
      complianceType
    });
  }

  async getCloudFormationStacks({ accountId, region, stackStatusFilter }) {
    return await this.callTool('getCloudFormationStacks', {
      accountId,
      region,
      stackStatusFilter
    });
  }

  async getLambdaFunctions({ accountId, region }) {
    return await this.callTool('getLambdaFunctions', {
      accountId,
      region
    });
  }

  async getS3Buckets({ accountId }) {
    return await this.callTool('getS3Buckets', {
      accountId
    });
  }

  async getVPCs({ accountId, region }) {
    return await this.callTool('getVPCs', {
      accountId,
      region
    });
  }

  async getIAMUsers({ accountId }) {
    return await this.callTool('getIAMUsers', {
      accountId
    });
  }

  async getIAMRoles({ accountId }) {
    return await this.callTool('getIAMRoles', {
      accountId
    });
  }

  async getCloudTrailEvents({ accountId, eventName, startTime, endTime, maxResults }) {
    return await this.callTool('getCloudTrailEvents', {
      accountId,
      eventName,
      startTime,
      endTime,
      maxResults
    });
  }

  async getStatus() {
    return {
      connected: this.isConnected,
      serverUrl: this.serverUrl,
      availableTools: this.availableTools?.length || 0,
      lastConnected: this.lastConnected,
      connectionRetries: this.connectionRetries
    };
  }

  getAvailableTools() {
    return this.availableTools || [];
  }

  isToolAvailable(toolName) {
    return this.availableTools?.some(tool => tool.name === toolName) || false;
  }
}

module.exports = AWSMCPClient;
